import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { email } from '../../support/dados';
import { docxComLinks, docxDeDuasPaginas } from '../../support/docx';
import { contratante, convidarAssistente, criarGrupo, criarOportunidade } from '../../support/cenario';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

// SPEC-079 (card #93): "Salvar em PDF" abre a impressão do navegador, sem <script> na janela.
const daqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

/** Contrato do funil: orçamento aceito pelo link público e contrato criado (editor ou de modelo Word). */
async function criarContrato(dono: Api, dados: { conteudo?: string; modeloId?: string }) {
  const lead = await criarOportunidade(dono, 'Casamento');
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
  const contrato = await dono.ok<{ id: string; documentoArquivoId?: string | null }>('POST', '/api/v1/contratos-funil', { oportunidadeId: lead.id, ...dados });
  return { lead, contratoId: contrato.id, documentoArquivoId: contrato.documentoArquivoId ?? null };
}

async function enviarWord(dono: Api, docx: Buffer): Promise<string> {
  const dados = new FormData();
  dados.append('arquivo', new Blob([new Uint8Array(docx)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'modelo.docx');
  const base = process.env.E2E_API_URL ?? 'http://localhost:18081';
  const r = await fetch(`${base}/api/v1/contratos/word`, { method: 'POST', headers: { authorization: `Bearer ${dono.token}` }, body: dados });
  expect(r.status, 'upload do Word').toBe(200);
  return ((await r.json()) as { arquivoId: string }).arquivoId;
}

/** A janela de impressão é do navegador: troca o `print()` dela por um contador, para o teste não depender do diálogo. */
async function vigiarJanelaDeImpressao(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    const abrir = window.open.bind(window);
    w.__impressoes = 0;
    window.open = (...args: Parameters<typeof window.open>) => {
      const janela = abrir(...args);
      if (janela) {
        w.__janela = janela;
        janela.print = () => { w.__impressoes++; };
      }
      return janela;
    };
  });
}

test.describe.serial('contrato: Salvar em PDF (SPEC-079)', () => {
  let dono: Api;
  let donoEmail: string;
  let editor: Awaited<ReturnType<typeof criarContrato>>;
  let word: Awaited<ReturnType<typeof criarContrato>>;

  test.beforeAll(async () => {
    donoEmail = email('dono-pdf');
    dono = await Api.novoDono(donoEmail);
    editor = await criarContrato(dono, { conteudo: '<p>Cláusula primeira do contrato do editor.</p>' });
    const arquivoId = await enviarWord(dono, docxDeDuasPaginas());
    const modelo = await dono.ok<{ id: string }>('POST', '/api/v1/contratos', { nome: `Modelo Word ${Date.now()}`, texto: '', formato: 'Word', wordArquivoId: arquivoId });
    word = await criarContrato(dono, { modeloId: modelo.id });
  });

  async function abrirVer(page: Page, oportunidade: string) {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/contratos-funil');
    await page.getByLabel('Buscar').fill(oportunidade);
    await page.getByRole('button', { name: 'Ver contrato' }).first().click();
    await expect(page.locator('mat-dialog-container')).toBeVisible();
  }

  test('contrato do editor: o botão agora é "Salvar em PDF" e a janela de impressão não tem script', async ({ page }) => {
    const erros = vigiarErros(page);
    await abrirVer(page, editor.lead.nome);
    const dialogo = page.locator('mat-dialog-container');

    await expect(dialogo.getByRole('button', { name: 'Salvar em PDF' })).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Imprimir' })).toHaveCount(0);
    await expect(dialogo.getByText('Salvar em PDF abre a impressão do navegador. Em Destino, escolha Salvar como PDF.')).toBeVisible();
    await expect(dialogo).toHaveAttribute('aria-describedby', 'contrato-pdf-instrucao');

    await vigiarJanelaDeImpressao(page);
    await dialogo.getByRole('button', { name: 'Salvar em PDF' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__impressoes)).toBe(1);

    const janela = await page.evaluate(() => {
      const j = (window as any).__janela as Window;
      return { titulo: j.document.title, scripts: j.document.scripts.length, url: j.location.href, texto: j.document.body.innerText };
    });
    expect(janela.titulo).toBe(`Contrato - ${editor.lead.nome}`);
    expect(janela.scripts, 'sem <script> na janela de impressão').toBe(0);
    expect(new URL(janela.url).pathname + new URL(janela.url).search, 'a URL da janela é a da lista, sem dado do contrato').toBe('/contratos-funil');
    expect(janela.texto).toContain('Cláusula primeira do contrato do editor.');

    // Ao terminar a impressão (ou cancelar), a janela fecha e o foco volta ao botão.
    await page.evaluate(() => (window as any).__janela.dispatchEvent(new Event('afterprint')));
    await expect.poll(() => page.evaluate(() => (window as any).__janela.closed)).toBe(true);
    await expect(dialogo.getByRole('button', { name: 'Salvar em PDF' })).toBeFocused();
    await erros.conferir();
  });

  test('contrato do editor: pop-up bloqueado mostra o aviso e nada quebra', async ({ page }) => {
    await abrirVer(page, editor.lead.nome);
    await page.evaluate(() => { window.open = () => null; });

    await page.locator('mat-dialog-container').getByRole('button', { name: 'Salvar em PDF' }).click();

    await expect(page.getByText('O navegador bloqueou a janela de impressão. Libere pop-ups para este site e tente de novo.')).toBeVisible();
    await expect(page.locator('mat-dialog-container')).toBeVisible();
  });

  test('contrato de modelo Word: Baixar Word e Salvar em PDF, com as duas folhas na impressão', async ({ page }) => {
    const erros = vigiarErros(page);
    await abrirVer(page, word.lead.nome);
    const dialogo = page.locator('mat-dialog-container');
    const salvar = dialogo.getByRole('button', { name: 'Salvar em PDF' });
    const baixar = dialogo.getByRole('button', { name: 'Baixar Word' });

    await expect(salvar).toBeEnabled();
    await expect(baixar).toBeEnabled();
    await expect(dialogo.locator('section.docx')).toHaveCount(2);

    const download = page.waitForEvent('download');
    await baixar.click();
    expect((await download).suggestedFilename()).toBe(`Contrato - ${word.lead.nome}.docx`);

    await vigiarJanelaDeImpressao(page);
    await salvar.click();
    await expect.poll(() => page.evaluate(() => (window as any).__impressoes)).toBe(1);

    const janela = await page.evaluate(() => {
      const j = (window as any).__janela as Window;
      const folhas = Array.from(j.document.querySelectorAll('.docx-wrapper section.docx'));
      return {
        titulo: j.document.title,
        scripts: j.document.scripts.length,
        url: j.location.href,
        texto: j.document.body.innerText,
        folhas: folhas.length,
        regraPagina: Array.from(j.document.querySelectorAll('style')).map((s) => s.textContent).join('\n').match(/@page\s*\{[^}]*\}/)?.[0] ?? '',
      };
    });
    expect(janela.titulo).toBe(`Contrato - ${word.lead.nome}`);
    expect(janela.scripts).toBe(0);
    expect(new URL(janela.url).pathname + new URL(janela.url).search).toBe('/contratos-funil');
    expect(janela.folhas, 'uma folha por página').toBe(2);
    expect(janela.regraPagina, 'o papel é o da caixa de impressão (card #124)').toMatch(/size:\s*auto/);
    expect(janela.regraPagina).toContain('margin: 0');
    expect(janela.texto).toContain('primeira página');
    expect(janela.texto).toContain('Segunda página');
    expect(janela.texto, 'a tag foi trocada pelo dado da oportunidade').not.toContain('{{contratante_nome}}');
    await erros.conferir();
  });

  test('contrato de modelo Word: o PDF que o Chromium gera da janela tem 2 páginas A4, sem página em branco', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'page.pdf() só existe no Chromium');
    await abrirVer(page, word.lead.nome);
    await vigiarJanelaDeImpressao(page);
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Salvar em PDF' }).click()]);
    await expect.poll(() => page.evaluate(() => (window as any).__impressoes)).toBe(1);

    // Gerar o PDF dispara afterprint, e o app fecha a janela nesse evento: aqui o teste desliga o close() da janela até ler o PDF.
    await popup.evaluate(() => { window.close = () => undefined; });
    const pdf = await popup.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
    const texto = pdf.toString('latin1');
    expect(texto.match(/\/Type\s*\/Page[^s]/g)?.length, 'páginas do PDF').toBe(2);
    const medida = texto.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    expect(Number(medida?.[1])).toBeCloseTo(595, -1);
    expect(Number(medida?.[2])).toBeCloseTo(842, -1);
  });

  test('outra conta e assistente sem o módulo não chegam ao contrato Word nem ao arquivo', async () => {
    expect(word.documentoArquivoId, 'o contrato de modelo Word guarda o .docx').toBeTruthy();

    const outro = await Api.novoDono(email('outro-pdf'));
    expect((await outro.get(`/api/v1/contratos-funil/${word.contratoId}`)).status).toBe(404);
    expect((await outro.get(`/api/v1/arquivos/${word.documentoArquivoId}`)).status).toBe(404);

    const grupo = await criarGrupo(dono, 'Sem contratos', { Clientes: 'Ver' });
    const assistente = await convidarAssistente(dono, grupo.id, 'semcontrato');
    expect((await assistente.api.get('/api/v1/contratos-funil')).status, 'sem módulo Orçamentos e contratos').toBe(403);
  });
  test('prévia do Word: link javascript: e data: do .docx perde o href e clicar não executa nada; https: continua', async ({ page }) => {
    const alvos = ['javascript:window.__pwn=1', 'JaVaScRiPt:window.__pwn=2', '  javascript:window.__pwn=3', 'data:text/html;base64,PHNjcmlwdD53aW5kb3cucGFyZW50Ll9fcHduPTQ8L3NjcmlwdD4=', 'https://aralu.com.br/ok'];
    const arquivoId = await enviarWord(dono, docxComLinks(alvos));
    const modelo = await dono.ok<{ id: string }>('POST', '/api/v1/contratos', { nome: `Modelo links ${Date.now()}`, texto: '', formato: 'Word', wordArquivoId: arquivoId });
    const hostil = await criarContrato(dono, { modeloId: modelo.id });

    await abrirVer(page, hostil.lead.nome);
    const dialogo = page.locator('mat-dialog-container');
    await expect(dialogo.locator('section.docx')).toHaveCount(1);
    await expect(dialogo.getByRole('button', { name: 'Salvar em PDF' })).toBeEnabled();

    const links = dialogo.locator('section.docx a');
    await expect(links).toHaveCount(5);
    expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual([null, null, null, null, 'https://aralu.com.br/ok']);
    expect(await dialogo.locator('section.docx').evaluate((el) => el.innerHTML)).not.toMatch(/javascript:|data:text\/html/i);

    // Clicar nos links sem href não executa nada nem sai da tela.
    for (let i = 0; i < 4; i++) await links.nth(i).click();
    expect(await page.evaluate(() => (window as any).__pwn)).toBeUndefined();
    await expect(page).toHaveURL(/\/contratos-funil/);

    // A janela de impressão continua limpa.
    await vigiarJanelaDeImpressao(page);
    await dialogo.getByRole('button', { name: 'Salvar em PDF' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__impressoes)).toBe(1);
    const janela = await page.evaluate(() => (window as any).__janela.document.documentElement.outerHTML as string);
    expect(janela).not.toMatch(/javascript:|<script/i);
  });
});
