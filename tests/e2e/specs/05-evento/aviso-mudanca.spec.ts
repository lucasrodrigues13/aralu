import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { email, unico } from '../../support/dados';
import { mailpit } from '../../support/mailpit';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #83: o "Editar evento" não tem mais "Notificar clientes / assistentes / assessor(a)". Quando a data,
 * o horário ou o local muda, a tela pergunta se avisa o casal e mostra o e-mail antes; nada sai sem confirmar.
 */
test.describe('evento: aviso de mudança de data, horário ou local', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('dono-aviso');
  const clienteEmail = email('cliente-aviso');
  const assunto = /Mudança no evento/;
  let dono: Api;
  let eventoId = '';

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    await dono.ok('PUT', '/api/v1/perfil', { nomeEmpresa: 'Casa Norte E2E' });
    const evento = await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
      tipo: 'Casamento',
      primeiroNome: 'Ana',
      segundoNome: 'Bruno',
      data: '2030-06-20',
      hora: '16:00:00',
      cerimonia: { nome: 'Igreja Matriz' },
      recepcao: { nome: 'Espaço Jardim' },
    });
    eventoId = evento.id;
    const cliente = await dono.ok<{ id: string }>('POST', '/api/v1/clientes', {
      nome: unico('Ana Cliente'),
      papel: 'Noiva',
      email: clienteEmail,
      ddi: '55',
      celular: '11988887777',
    });
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/clientes`, { clienteId: cliente.id });
  });

  async function abrirEdicao(page: Page) {
    await page.goto(`/eventos/${eventoId}`);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const modal = page.locator('mat-dialog-container').filter({ hasText: 'Editar evento' });
    await expect(modal.locator('app-campo-data[rotulo="Data"] input')).toHaveValue(/\d{2}\/\d{2}\/\d{4}/);
    return modal;
  }

  async function digitar(modal: ReturnType<Page['locator']>, seletor: string, valor: string) {
    const campo = modal.locator(seletor);
    await campo.fill('');
    await campo.pressSequentially(valor);
  }

  const aviso = (page: Page) => page.locator('mat-dialog-container').filter({ hasText: 'Avisar o casal sobre a mudança?' });

  test('sem as opções de notificar; salvar sem mudança não pergunta nada', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page);
    await expect(modal).not.toContainText(/Notificar/i);
    await expect(modal.getByText('Salvar na agenda')).toBeVisible();

    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');
    await expect(aviso(page)).toHaveCount(0);
    expect(await mailpit.contar(clienteEmail, assunto)).toBe(0);
    await erros.conferir();
  });

  test('renomear o evento não é mudança avisada: salva sem abrir o aviso e sem e-mail (card #86)', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page);
    const nome = modal.getByLabel('Nome do evento', { exact: true });
    await expect(nome).not.toHaveValue('');
    await nome.fill('Casamento Ana e Bruno');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();

    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');
    await expect(aviso(page)).toHaveCount(0);
    expect((await dono.ok('GET', `/api/v1/eventos/${eventoId}`)).nome).toBe('Casamento Ana e Bruno');
    expect(await mailpit.contar(clienteEmail, assunto)).toBe(0);
    await erros.conferir();
  });

  test('"Voltar" não salva; "Salvar sem avisar" salva sem e-mail', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);

    let modal = await abrirEdicao(page);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '1800');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(aviso(page)).toContainText('Horário: 18:00 (antes: 16:00).');
    await aviso(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(aviso(page)).toHaveCount(0);
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Cancelar' }).click();
    expect((await dono.ok('GET', `/api/v1/eventos/${eventoId}`)).hora).toBe('16:00:00');

    modal = await abrirEdicao(page);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '1800');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await aviso(page).getByRole('button', { name: 'Salvar sem avisar' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');
    expect((await dono.ok('GET', `/api/v1/eventos/${eventoId}`)).hora).toBe('18:00:00');
    expect(await mailpit.contar(clienteEmail, assunto)).toBe(0);
    await erros.conferir();
  });

  test('mudar a data mostra a mensagem e "Salvar e avisar" envia o e-mail com o recado', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page);
    await digitar(modal, 'app-campo-data[rotulo="Data"] input', '04072030');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();

    const dialogo = aviso(page);
    await expect(dialogo).toContainText(clienteEmail);
    await expect(dialogo).toContainText('Casa Norte E2E atualizou os dados do evento');
    await expect(dialogo).toContainText('Data: 04/07/2030 (antes: 20/06/2030).');
    await dialogo.getByLabel('Recado (opcional)').fill('O buffet já está avisado.');
    await expect(dialogo).toContainText('O buffet já está avisado.');
    await dialogo.getByRole('button', { name: 'Salvar e avisar' }).click();

    // falhas = 0: sucesso, sem o texto de aviso nem de erro.
    const toast = page.locator('.aralu-toast');
    await expect(toast).toContainText('Evento atualizado e aviso enviado.');
    await expect(toast).toHaveClass(/toast-sucesso/);
    await expect(toast).not.toContainText('não receberam');
    expect((await dono.ok('GET', `/api/v1/eventos/${eventoId}`)).data).toBe('2030-07-04');
    const mensagem = await mailpit.esperar(clienteEmail, assunto);
    expect(mensagem.Text).toContain('Data: 04/07/2030 (antes: 20/06/2030).');
    expect(mensagem.Text).toContain('O buffet já está avisado.');
    expect(await mailpit.contar(clienteEmail, assunto)).toBe(1);
    await erros.conferir();
  });

  /** Muda o horário (cada teste usa um novo, para sempre haver mudança) e confirma "Salvar e avisar"; a resposta do envio é simulada. */
  async function salvarEAvisarComEnvio(page: Page, horario: string, resposta: { status: number; corpo: unknown }) {
    await page.route(`**/api/v1/eventos/${eventoId}/aviso-mudanca`, (rota) =>
      rota.request().method() === 'POST'
        ? rota.fulfill({ status: resposta.status, contentType: 'application/json', body: JSON.stringify(resposta.corpo) })
        : rota.fallback());
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', horario);
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await aviso(page).getByRole('button', { name: 'Salvar e avisar' }).click();
  }

  test('falhas > 0: aviso (não sucesso) com as contagens, sem nome nem e-mail', async ({ page }) => {
    const erros = vigiarErros(page);
    await salvarEAvisarComEnvio(page, '2100', { status: 200, corpo: { enviados: 1, falhas: 2 } });

    const toast = page.locator('.aralu-toast');
    await expect(toast).toContainText('Evento atualizado. O aviso chegou a 1 cliente; 2 não receberam. Confira os e-mails cadastrados.');
    await expect(toast).toHaveClass(/toast-aviso/);
    await expect(toast).not.toHaveClass(/toast-sucesso/);
    await expect(toast).not.toContainText(clienteEmail);
    await expect(toast).not.toContainText('aviso enviado');
    await erros.conferir();
  });

  test('um cliente não recebeu: singular ("1 não recebeu")', async ({ page }) => {
    await salvarEAvisarComEnvio(page, '2110', { status: 200, corpo: { enviados: 2, falhas: 1 } });

    const toast = page.locator('.aralu-toast');
    await expect(toast).toContainText('Evento atualizado. O aviso chegou a 2 clientes; 1 não recebeu. Confira os e-mails cadastrados.');
    await expect(toast).toHaveClass(/toast-aviso/);
  });

  test('todos falharam: "não chegou a nenhum cliente", sem repetir a ideia', async ({ page }) => {
    await salvarEAvisarComEnvio(page, '2120', { status: 200, corpo: { enviados: 0, falhas: 2 } });

    const toast = page.locator('.aralu-toast');
    await expect(toast).toContainText('Evento atualizado, mas o aviso não chegou a nenhum cliente. Confira os e-mails cadastrados.');
    await expect(toast).toHaveClass(/toast-aviso/);
    await expect(toast).not.toContainText('não receberam');
  });

  test('todos falham (400): o erro com a mensagem do servidor fica visível sozinho, sem o sucesso por cima', async ({ page }) => {
    const erros = vigiarErros(page);
    await salvarEAvisarComEnvio(page, '2200', { status: 400, corpo: { code: 'erro', message: 'Não foi possível enviar o aviso.' } });

    const toast = page.locator('.aralu-toast');
    await expect(toast).toContainText('Não foi possível enviar o aviso.');
    await expect(toast).toHaveClass(/toast-erro/);
    // Só um aviso na tela, e ele não some logo depois de abrir.
    await expect(page.locator('.aralu-toast')).toHaveCount(1);
    await page.waitForTimeout(1500);
    await expect(toast).toBeVisible();
    await expect(toast).not.toHaveClass(/toast-sucesso/);
    await erros.conferir();
  });
});
