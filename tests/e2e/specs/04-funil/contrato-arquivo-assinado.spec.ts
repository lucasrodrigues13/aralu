import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { email } from '../../support/dados';
import { contratante, criarOportunidade } from '../../support/cenario';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

// Cópia assinada por fora da Aralu (papel, gov.br, outra ferramenta) anexada ao contrato do funil.
const daqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
const pdf = (nome: string) => ({ name: nome, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });

test.describe.serial('contrato: anexar o arquivo assinado', () => {
  let dono: Api;
  let donoEmail: string;
  let lead: Awaited<ReturnType<typeof criarOportunidade>>;
  let contratoId: string;

  test.beforeAll(async () => {
    donoEmail = email('dono-assinado');
    dono = await Api.novoDono(donoEmail);
    lead = await criarOportunidade(dono, 'Casamento');
    const orcamento = await dono.ok<{ id: string }>('POST', '/api/v1/orcamentos-funil', { oportunidadeId: lead.id, conteudo: '<p>Proposta</p>', valor: 8000 });
    await dono.ok('PUT', `/api/v1/orcamentos-funil/${orcamento.id}/parcelas`, { quantidadeParcelas: 5, primeiraParcela: daqui(30), comEntrada: false });
    const enviado = await dono.ok<{ tokenLink: string }>('POST', `/api/v1/orcamentos-funil/${orcamento.id}/enviar`, {});
    const visitante = new Api();
    await visitante.ok('GET', `/api/v1/publico/propostas/${enviado.tokenLink}`);
    await visitante.ok('POST', `/api/v1/publico/propostas/${enviado.tokenLink}/resposta`, {
      tipo: 'Aceitar',
      mensagem: 'Fechado!',
      contratante: contratante(`Contratante ${lead.nome}`, lead.email),
    });
    contratoId = (await dono.ok<{ id: string }>('POST', '/api/v1/contratos-funil', { oportunidadeId: lead.id, conteudo: '<p>Contrato</p>' })).id;
  });

  const contrato = () => dono.ok<{ situacao: string; assinadoEm: string | null; arquivoAssinado: { nome: string } | null }>('GET', `/api/v1/contratos-funil/${contratoId}`);

  async function abrirMenu(page: Page) {
    await page.getByLabel('Buscar').fill(lead.nome);
    await page.getByRole('button', { name: 'Mais ações' }).first().click();
  }

  async function escolherArquivo(page: Page, nome: string) {
    const dialogo = page.locator('mat-dialog-container');
    await dialogo.locator('input[type=file]').setInputFiles(pdf(nome));
    await dialogo.getByRole('button', { name: 'Enviar' }).click();
  }

  test('anexar no contrato em andamento guarda o arquivo e marca como assinado; depois dá para trocar e remover', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/contratos-funil');

    await abrirMenu(page);
    await expect(page.getByRole('menuitem', { name: 'Abrir contrato assinado' })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Anexar contrato assinado' }).click();
    await escolherArquivo(page, 'assinado.pdf');
    await expect(page.getByText('Arquivo anexado. O contrato foi marcado como assinado.')).toBeVisible();
    expect(await contrato()).toMatchObject({ situacao: 'Assinado', arquivoAssinado: { nome: 'assinado.pdf' } });

    await page.getByRole('radio', { name: 'Assinados' }).click();
    await expect(page.getByText('Arquivo assinado anexado')).toBeVisible();

    await abrirMenu(page);
    await expect(page.getByRole('menuitem', { name: 'Abrir contrato assinado' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Anexar contrato assinado' })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Trocar arquivo assinado' }).click();
    await escolherArquivo(page, 'assinado-v2.pdf');
    await expect(page.getByText('Arquivo assinado trocado.')).toBeVisible();
    expect((await contrato()).arquivoAssinado?.nome).toBe('assinado-v2.pdf');

    await abrirMenu(page);
    await page.getByRole('menuitem', { name: 'Remover arquivo assinado' }).click();
    await page.locator('mat-dialog-container').getByRole('button', { name: 'Remover' }).click();
    await expect(page.getByText('Arquivo assinado removido.')).toBeVisible();
    await expect(page.getByText('Arquivo assinado anexado')).toHaveCount(0);
    expect(await contrato()).toMatchObject({ situacao: 'Assinado', arquivoAssinado: null });
    await erros.conferir();
  });
});
