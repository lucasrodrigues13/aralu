import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { email, unico } from '../../support/dados';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #86 (SPEC-073): "Editar evento" tem o campo "Nome do evento" (obrigatório, até 200 caracteres) e, no
 * casamento, "Nomes do casal" (Nome 1 e Nome 2) que não mudam o nome do evento. A montagem "A & B" saiu da edição.
 */
test.describe('evento: nome do evento e nomes do casal', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('dono-nome');
  const nomeCliente = unico('Ana Cliente');
  let dono: Api;
  let casamentoId = '';
  let aniversarioId = '';

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    const casamento = await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
      tipo: 'Casamento',
      primeiroNome: 'Ana & Bia',
      data: '2030-06-20',
      hora: '16:00:00',
      cerimonia: { nome: 'Igreja Matriz' },
      recepcao: { nome: 'Espaço Jardim' },
    });
    casamentoId = casamento.id;
    const cliente = await dono.ok<{ id: string }>('POST', '/api/v1/clientes', {
      nome: nomeCliente,
      papel: 'Noiva',
      email: email('cliente-nome'),
      ddi: '55',
      celular: '11988887777',
    });
    await dono.ok('POST', `/api/v1/eventos/${casamentoId}/clientes`, { clienteId: cliente.id });
    const aniversario = await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
      tipo: 'Aniversario',
      primeiroNome: unico('Festa'),
      data: '2030-08-10',
      hora: '19:00:00',
      recepcao: { nome: 'Salão' },
    });
    aniversarioId = aniversario.id;
  });

  async function abrirEdicao(page: Page, id: string) {
    await page.goto(`/eventos/${id}`);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const modal = page.locator('mat-dialog-container').filter({ hasText: 'Editar evento' });
    await expect(modal.locator('app-campo-data[rotulo="Data"] input')).toHaveValue(/\d{2}\/\d{2}\/\d{4}/);
    return modal;
  }

  const nomeDoEvento = (modal: ReturnType<Page['locator']>) => modal.getByLabel('Nome do evento', { exact: true });

  test('casamento: abre com o nome do evento e Nome 1 vindo do cliente; renomear não mexe nos nomes do casal', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamentoId);

    await expect(nomeDoEvento(modal)).toHaveValue('Ana & Bia');
    await expect(modal.getByText('Nomes do casal', { exact: true })).toBeVisible();
    await expect(modal.getByLabel('Nome 1', { exact: true })).toHaveValue(nomeCliente);
    await expect(modal.getByLabel('Nome 2', { exact: true })).toHaveValue('');
    await expect(modal.getByText('Preenchidos com os clientes do evento. Confira antes de salvar.')).toBeVisible();
    await expect(modal).not.toContainText(/noiva|noivo/i);

    await nomeDoEvento(modal).fill('Casamento Ana e Bia');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');

    const salvo = await dono.ok('GET', `/api/v1/eventos/${casamentoId}`);
    expect(salvo.nome).toBe('Casamento Ana e Bia');
    expect(salvo.primeiroNome).toBe(nomeCliente);
    await expect(page.getByRole('heading', { name: 'Casamento Ana e Bia', level: 3 })).toBeVisible();
    await erros.conferir();
  });

  test('Nome 1 e Nome 2 gravados voltam ao reabrir e não mudam o nome do evento', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamentoId);
    await modal.getByLabel('Nome 1', { exact: true }).fill('Ana');
    await modal.getByLabel('Nome 2', { exact: true }).fill('Bia');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');

    const salvo = await dono.ok('GET', `/api/v1/eventos/${casamentoId}`);
    expect(salvo.nome).toBe('Casamento Ana e Bia');
    expect([salvo.primeiroNome, salvo.segundoNome]).toEqual(['Ana', 'Bia']);

    const reaberto = await abrirEdicao(page, casamentoId);
    await expect(reaberto.getByLabel('Nome 1', { exact: true })).toHaveValue('Ana');
    await expect(reaberto.getByLabel('Nome 2', { exact: true })).toHaveValue('Bia');
    await expect(reaberto.getByText('Opcional. Não mudam o nome do evento.')).toBeVisible();
    await erros.conferir();
  });

  test('nome vazio não envia: volta para a primeira aba, marca o campo e mostra o erro', async ({ page }) => {
    const erros = vigiarErros(page);
    const puts: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PUT' && r.url().includes(`/api/v1/eventos/${casamentoId}`)) puts.push(r.url());
    });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamentoId);
    await nomeDoEvento(modal).fill('   ');
    await modal.getByRole('tab', { name: 'Detalhes' }).click();
    await modal.getByRole('button', { name: 'Salvar evento' }).click();

    await expect(modal.getByRole('tab', { name: 'Informações gerais' })).toHaveAttribute('aria-selected', 'true');
    await expect(modal.getByText('Informe o nome do evento.')).toBeVisible();
    await expect(nomeDoEvento(modal)).toBeFocused();
    expect(puts).toEqual([]);
    expect((await dono.ok('GET', `/api/v1/eventos/${casamentoId}`)).nome).toBe('Casamento Ana e Bia');
    await erros.conferir();
  });

  test('o campo não aceita mais de 200 caracteres', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamentoId);
    await nomeDoEvento(modal).fill('x'.repeat(201));
    await expect(nomeDoEvento(modal)).toHaveValue('x'.repeat(200));
  });

  test('o servidor recusa: a mensagem dele aparece e a edição continua aberta com o que foi digitado', async ({ page }) => {
    const erros = vigiarErros(page);
    await page.route(`**/api/v1/eventos/${casamentoId}`, (rota) =>
      rota.request().method() === 'PUT'
        ? rota.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'erro', message: 'Informe o nome do evento.' }) })
        : rota.fallback());
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamentoId);
    await nomeDoEvento(modal).fill('Nome que o servidor recusa');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();

    await expect(page.locator('.aralu-toast')).toContainText('Informe o nome do evento.');
    await expect(modal).toBeVisible();
    await expect(nomeDoEvento(modal)).toHaveValue('Nome que o servidor recusa');
    await erros.conferir();
  });

  test('aniversário: um campo só, com o nome do evento, e renomear grava', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, aniversarioId);

    await expect(modal.getByLabel('Nome do aniversariante', { exact: true })).toHaveValue(/Festa/);
    await expect(modal.getByText('Nomes do casal')).toHaveCount(0);
    await modal.getByLabel('Nome do aniversariante', { exact: true }).fill('Aniversário de 50 anos do João');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');

    const salvo = await dono.ok('GET', `/api/v1/eventos/${aniversarioId}`);
    expect(salvo.nome).toBe('Aniversário de 50 anos do João');
    expect(salvo.primeiroNome).toBe('Aniversário de 50 anos do João');
    await erros.conferir();
  });

  test('celular: o nome do evento é o primeiro campo visível ao abrir a edição @celular', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamentoId);
    await expect(nomeDoEvento(modal)).toBeInViewport();
    await expect(modal.getByLabel('Nome 1', { exact: true })).toBeVisible();
  });
});
