import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { convidarAssistente, criarGrupo } from '../../support/cenario';
import { email, unico } from '../../support/dados';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #87 (SPEC-071): "Nova cobrança" na Gestão Financeira. Lança o que o cliente paga à assessoria, com as
 * parcelas, sem passar pelo funil. É só registro: nada vai ao Asaas, e a resposta não traz telefone nem Pix.
 */
test.describe('gestão financeira: nova cobrança', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('dono-cobranca');
  const outroEmail = email('outro-cobranca');
  const nomeEvento = unico('Casamento Cobranca');
  const nomeCliente = unico('Ana Cliente');
  let dono: Api;
  let outro: Api;
  let eventoId = '';
  let clienteId = '';

  const dialogo = (page: Page) => page.locator('mat-dialog-container').filter({ hasText: 'Nova cobrança' });
  const campo = (d: ReturnType<typeof dialogo>, rotulo: string) => d.locator('.campo').filter({ hasText: rotulo }).locator('input').first();
  const contratos = () => dono.ok<any[]>('GET', '/api/v1/contratos-funil');

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    outro = await Api.novoDono(outroEmail);
    const evento = await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
      tipo: 'Casamento', primeiroNome: nomeEvento, data: '2030-06-20', hora: '16:00:00', cerimonia: { nome: 'Igreja' }, recepcao: { nome: 'Espaço' },
    });
    eventoId = evento.id;
    const cliente = await dono.ok<{ id: string }>('POST', '/api/v1/clientes', {
      nome: nomeCliente, papel: 'Noiva', email: email('cli-cobranca'), ddi: '55', celular: '11988887777',
    });
    clienteId = cliente.id;
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/clientes`, { clienteId });
  });

  test('evento + cliente do evento + 30% de entrada: a prévia e a cobrança lançada batem com o exemplo do card (critérios 2 a 4)', async ({ page }) => {
    const erros = vigiarErros(page);
    const urls: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    await expect(page.getByText('Nenhuma cobrança ainda')).toBeVisible();
    await page.getByRole('button', { name: 'Nova cobrança' }).click();
    const d = dialogo(page);

    await d.getByLabel('Evento (opcional)').fill(nomeEvento);
    await page.getByRole('option', { name: new RegExp(nomeEvento) }).click();
    // O evento preenche o cliente e sugere a 1ª parcela 10 dias antes (20/06/2030 → 10/06/2030).
    await expect(d.getByText(`Vinculado: ${nomeCliente}`)).toBeVisible();
    await expect(d.getByLabel('Vencimento da 1ª parcela')).toHaveValue('10/06/2030');
    await expect(d.getByText('10 dias antes do evento. Pode mudar.')).toBeVisible();

    await // O campo de dinheiro recebe os centavos digitados: 1000000 = R$ 10.000,00.
    await campo(d, 'Valor total').fill('1000000');
    await d.getByText('Tem entrada').click();
    await d.locator('.campo').filter({ hasText: 'Entrada em' }).getByRole('combobox').click();
    await page.getByRole('option', { name: 'Porcentagem (%)' }).click();
    await d.getByLabel('Entrada (%)').fill('30');
    await d.getByLabel('Data da entrada').fill('28/11/2026');

    const prévia = d.locator('table.tabela tbody tr');
    await expect(prévia.nth(0)).toContainText('Entrada');
    await expect(prévia.nth(0)).toContainText('3.000,00');
    await expect(prévia.nth(1)).toContainText('Parcela 1');
    await expect(prévia.nth(1)).toContainText('7.000,00');
    await expect(prévia.nth(2)).toContainText('10.000,00');

    const resposta = page.waitForResponse((r) => r.url().includes('/api/v1/gestao-financeira/cobrancas') && r.request().method() === 'POST');
    await d.getByRole('button', { name: 'Lançar cobrança' }).click();
    const lancada = await resposta;
    expect(lancada.status()).toBe(201);
    // A resposta é o contrato da lista: telefone e chave Pix vêm nulos, e o celular do cliente não aparece em lugar nenhum.
    const json = await lancada.json();
    expect(json.oportunidadeTelefone ?? null).toBeNull();
    expect(json.chavePix ?? null).toBeNull();
    expect(JSON.stringify(json)).not.toContain('11988887777');

    await expect(page.locator('.toast-sucesso')).toContainText('Cobrança lançada. As parcelas já estão na lista.');
    const linha = page.locator('table.tabela-contratos tbody tr').filter({ hasText: nomeEvento });
    await expect(linha).toContainText('Lançado aqui em');
    await expect(linha).toContainText('10.000,00');

    const lista = await contratos();
    const contrato = lista.find((c) => c.lancado);
    expect(contrato.eventoId).toBe(eventoId);
    expect(contrato.parcelas.map((p: any) => [p.entrada, p.valor, p.vencimento.slice(0, 10)])).toEqual([
      [true, 3000, '2026-11-28'],
      [false, 7000, '2030-06-10'],
    ]);
    // A oportunidade por trás está no funil, no estágio Contratado.
    const oportunidades = await dono.ok<any[]>('GET', '/api/v1/oportunidades');
    expect(oportunidades.some((o) => o.eventoId === eventoId)).toBe(true);
    // Nome, valor e celular nunca vão para a URL.
    expect(urls.filter((u) => u.includes(nomeCliente) || u.includes('10000') || u.includes('11988887777'))).toEqual([]);
    await erros.conferir();
  });

  test('cliente novo, sem evento, à vista: cria o cliente e a cobrança aparece com o saldo (critérios 1 e 2)', async ({ page }) => {
    const erros = vigiarErros(page);
    const novo = unico('Marina Cliente');
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    await page.getByRole('button', { name: 'Nova cobrança' }).click();
    const d = dialogo(page);

    await d.getByLabel('Cliente', { exact: true }).fill(novo);
    await page.getByRole('option', { name: /Criar novo cliente/ }).click();
    await expect(d.getByLabel('Nome do cliente')).toHaveValue(novo);
    await d.getByLabel('WhatsApp').fill('11977776666');
    await campo(d, 'Valor total').fill('250000');
    await d.getByLabel('Vencimento da 1ª parcela').fill('15/12/2026');
    await d.getByRole('button', { name: 'Lançar cobrança' }).click();

    await expect(page.locator('.toast-sucesso')).toContainText('Cobrança lançada.');
    const linha = page.locator('table.tabela-contratos tbody tr').filter({ hasText: novo });
    await expect(linha).toContainText('2.500,00');
    await expect(linha).toContainText('À vista, a receber');
    const clientes = await dono.ok<any[]>('GET', '/api/v1/clientes');
    expect(clientes.some((c) => c.nome === novo)).toBe(true);
    await erros.conferir();
  });

  test('o servidor recusa: a mensagem dele aparece no diálogo, que continua aberto com o que foi digitado', async ({ page }) => {
    await page.route('**/api/v1/gestao-financeira/cobrancas', (rota) =>
      rota.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'validacao', message: 'O valor total passa do limite permitido.' }) }));
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    await page.getByRole('button', { name: 'Nova cobrança' }).click();
    const d = dialogo(page);
    await d.getByLabel('Cliente', { exact: true }).fill(nomeCliente);
    await page.getByRole('option', { name: new RegExp('^' + nomeCliente) }).click();
    await campo(d, 'Valor total').fill('999900');
    await d.getByLabel('Vencimento da 1ª parcela').fill('15/12/2026');
    await d.getByRole('button', { name: 'Lançar cobrança' }).click();

    await expect(d.getByRole('alert')).toContainText('O valor total passa do limite permitido.');
    await expect(d).toBeVisible();
    await expect(campo(d, 'Valor total')).toHaveValue('9.999,00');
  });

  test('sem cliente nem valor, nada é enviado e os erros de campo aparecem', async ({ page }) => {
    const enviados: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/gestao-financeira/')) enviados.push(r.url()); });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    await page.getByRole('button', { name: 'Nova cobrança' }).click();
    const d = dialogo(page);
    await d.getByRole('button', { name: 'Lançar cobrança' }).click();

    await expect(d.getByText('Escolha um cliente ou crie um novo.')).toBeVisible();
    await expect(d.getByText('Informe o valor total.')).toBeVisible();
    await expect(d.getByText('Informe o vencimento da 1ª parcela.')).toBeVisible();
    expect(enviados).toEqual([]);
  });

  test('aba Financeiro do evento: a frase e o link abrem a Gestão Financeira com o diálogo e o evento já escolhidos (critério 10)', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/eventos/${eventoId}/dinheiro`);
    await expect(page.getByText('Pagamentos a fornecedores deste evento. O que o cliente paga à assessoria fica na Gestão Financeira.')).toBeVisible();
    await page.getByRole('link', { name: 'Lançar cobrança do cliente' }).click();

    const d = dialogo(page);
    await expect(d).toBeVisible();
    await expect(d.getByLabel('Evento (opcional)')).toHaveValue(nomeEvento);
    await expect(d.getByText(/Este evento já tem uma cobrança de/)).toBeVisible();
    // A URL é limpa: voltar do navegador não reabre o diálogo.
    await expect(page).toHaveURL(/\/gestao-financeira$/);
    await erros.conferir();
  });

  test('refazer parcelamento usa o valor lançado; Contratos mostra o lançado sem texto (critério 5)', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    const linha = page.locator('table.tabela-contratos tbody tr').filter({ hasText: nomeEvento });
    await linha.getByRole('button', { name: 'Refazer parcelamento' }).click();
    const d = page.locator('mat-dialog-container').filter({ hasText: 'Refazer parcelamento' });
    await expect(d).toContainText('O valor lançado é');
    await expect(d).toContainText('10.000,00');
    await d.getByLabel('Número de parcelas').fill('2');
    await d.getByLabel('Vencimento da 1ª parcela').fill('01/07/2030');
    await d.getByRole('button', { name: 'Salvar parcelamento' }).click();
    await expect(page.locator('.toast-sucesso')).toContainText('Parcelamento salvo.');
    const contrato = (await contratos()).find((c) => c.eventoId === eventoId);
    expect(contrato.parcelas.map((p: any) => p.valor)).toEqual([5000, 5000]);

    await page.goto('/contratos-funil');
    await expect(page.getByText('Lançado na Gestão Financeira').first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver contrato' }).first().click();
    await expect(page.getByText('Contrato sem texto')).toBeVisible();
    await expect(page.getByText('Ele foi lançado na Gestão Financeira. Use Editar para escrever o texto.')).toBeVisible();
    await erros.conferir();
  });

  test('permissão: assistente sem financeiro não abre a Gestão Financeira e leva 403 no POST; outra conta leva 404 (critérios 8 e 9)', async ({ page }) => {
    const grupo = await criarGrupo(dono, 'Sem financeiro', { Eventos: 'Editar', Clientes: 'Editar' });
    const assistente = await convidarAssistente(dono, grupo.id, 'sem-financeiro');
    const pedido = {
      clienteId,
      eventoId: null,
      valorTotal: 100,
      parcelamento: { quantidadeParcelas: 1, primeiraParcela: '2030-01-10', comEntrada: false, baseEntrada: null, valorEntrada: null, dataEntrada: null },
    };
    expect((await assistente.api.post('/api/v1/gestao-financeira/cobrancas', pedido)).status).toBe(403);
    expect((await outro.post('/api/v1/gestao-financeira/cobrancas', pedido)).status).toBe(404);
    expect((await outro.post('/api/v1/gestao-financeira/cobrancas', { ...pedido, clienteId: null, clienteNovo: { nome: 'Fulana', whatsApp: '11999990000' }, eventoId })).status).toBe(404);

    await entrarPelaTela(page, assistente.email, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    await expect(page).not.toHaveURL(/\/gestao-financeira/);
    await expect(page.getByRole('button', { name: 'Nova cobrança' })).toHaveCount(0);
    // A aba Financeiro do evento também some do alcance dela: sem o link para lançar.
    await page.goto(`/eventos/${eventoId}/dinheiro`);
    await expect(page.getByRole('link', { name: 'Lançar cobrança do cliente' })).toHaveCount(0);
  });

  test('celular: o diálogo vira uma coluna, a prévia cabe e o botão de lançar fica à vista @celular', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'só no projeto celular');
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/gestao-financeira');
    await page.getByRole('button', { name: 'Nova cobrança' }).click();
    const d = dialogo(page);
    await expect(d.getByRole('button', { name: 'Lançar cobrança' })).toBeVisible();
    await campo(d, 'Valor total').fill('120000');
    await d.getByLabel('Vencimento da 1ª parcela').fill('15/12/2026');
    await expect(d.locator('table.tabela')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  });
});
