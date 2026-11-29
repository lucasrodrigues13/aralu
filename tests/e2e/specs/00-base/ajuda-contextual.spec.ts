import { test, expect } from '@playwright/test';
import { URLS } from '../../playwright.config';
import { Api } from '../../support/api';
import { email } from '../../support/dados';
import { fecharLead } from '../../support/cenario';
import { abrirLogado, vigiarErros } from '../../support/tela';

// Ajuda contextual (SPEC-081): o (?) abre o manual no modal, já na seção da tela.
test.describe('ajuda contextual (?)', () => {
  let dono: Api;
  let donaEmail: string;
  let eventoId: string;

  const sessao = () => ({ token: dono.token!, email: donaEmail, papeis: ['Organizer'] });
  const painel = (page: import('@playwright/test').Page) => page.locator('.painel-ajuda');
  const hashDoManual = (page: import('@playwright/test').Page) =>
    page.evaluate(() => (document.querySelector('.painel-ajuda iframe') as HTMLIFrameElement).contentWindow!.location.hash);

  test.beforeAll(async () => {
    donaEmail = email('dono-ajuda');
    dono = await Api.novoDono(donaEmail);
    eventoId = (await fecharLead(dono, 'Casamento')).eventoId;
  });

  test('em /eventos o (?) abre o manual na seção Eventos, com o foco de volta no (?) ao fechar com Esc', async ({ page }) => {
    const erros = vigiarErros(page);
    await abrirLogado(page, sessao(), '/eventos');

    const ajuda = page.getByRole('button', { name: 'Ajuda desta tela' });
    await ajuda.click();

    await expect(painel(page)).toBeVisible();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(/Eventos/);
    const quadro = page.frameLocator('.painel-ajuda iframe');
    await expect(quadro.locator('#tela-eventos')).toBeVisible();
    await expect(quadro.locator('#tela-eventos')).toBeInViewport();
    expect(await hashDoManual(page)).toBe('#tela-eventos');
    expect(page.url()).not.toContain('tela-eventos');

    // O manual está dentro do modal, não bloqueado pelo navegador.
    await expect(page.locator('.painel-ajuda iframe')).toHaveAttribute('src', '/manual/index.html');
    await expect(page.locator('.painel-ajuda iframe')).toHaveAttribute('sandbox', 'allow-same-origin');

    // Teclado: Esc fecha e o foco volta ao (?).
    await page.keyboard.press('Escape');
    await expect(painel(page)).toHaveCount(0);
    await expect(ajuda).toBeFocused();
    await erros.conferir();
  });

  test('em /eventos/<id>/convidados a seção é a do evento e nada da URL vai para o link', async ({ page }) => {
    await abrirLogado(page, sessao(), `/eventos/${eventoId}/convidados`);
    await page.getByRole('button', { name: 'Ajuda desta tela' }).click();

    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(/Convidados do evento/);
    const nova = painel(page).getByRole('link', { name: 'Abrir em nova aba' });
    await expect(nova).toHaveAttribute('href', '/manual/index.html#tela-evento-convidados');
    await expect(nova).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await nova.getAttribute('href')).not.toContain(eventoId);
    expect(await page.locator('.painel-ajuda iframe').getAttribute('src')).not.toContain(eventoId);
    expect(await hashDoManual(page)).toBe('#tela-evento-convidados');
  });

  test('"Ver no Manual de uso" leva a /ajuda?secao=<id> com o manual na seção', async ({ page }) => {
    await abrirLogado(page, sessao(), '/eventos');
    await page.getByRole('button', { name: 'Ajuda desta tela' }).click();
    await painel(page).getByRole('button', { name: 'Ver no Manual de uso' }).click();

    await expect(page).toHaveURL(/\/ajuda\?secao=tela-eventos$/);
    await expect(page.locator('.painel-ajuda')).toHaveCount(0);
    await expect(page.frameLocator('iframe.manual').locator('#tela-eventos')).toBeInViewport();
    // A própria tela de Ajuda não tem (?).
    await expect(page.getByRole('button', { name: 'Ajuda desta tela' })).toHaveCount(0);
  });

  test('no modal Novo evento o (?) abre por cima, sem "Ver no Manual", e o modal mantém o que foi digitado', async ({ page }) => {
    await abrirLogado(page, sessao(), '/eventos');
    await page.getByRole('button', { name: 'Novo evento' }).first().click();
    const modal = page.locator('mat-dialog-container').first();
    await modal.getByRole('option', { name: /Casamento/ }).click();
    await modal.locator('input[formcontrolname="primeiroNome"]').fill('Ana e Pedro');

    await modal.getByRole('button', { name: 'Ajuda', exact: true }).click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(/cadastrar e editar evento/i);
    await expect(painel(page).getByRole('button', { name: 'Ver no Manual de uso' })).toHaveCount(0);
    expect(await hashDoManual(page)).toBe('#tela-evento-cadastro');

    await painel(page).locator('mat-dialog-actions').getByRole('button', { name: 'Fechar' }).click();
    await expect(painel(page)).toHaveCount(0);
    await expect(modal.locator('input[formcontrolname="primeiroNome"]')).toHaveValue('Ana e Pedro');
    await expect(modal.getByRole('button', { name: 'Ajuda', exact: true })).toBeFocused();
  });

  test('/ajuda?secao= com valor fora da lista abre o manual do início, sem erro e sem refletir o valor', async ({ page }) => {
    const erros = vigiarErros(page);
    await abrirLogado(page, sessao(), '/ajuda?secao=' + encodeURIComponent('x"><img src=x onerror=alert(1)>'));

    await expect(page.getByRole('heading', { name: 'Manual de uso', level: 1 })).toBeVisible();
    await expect(page.locator('iframe.manual')).toHaveAttribute('src', '/manual/index.html');
    expect(await page.locator('iframe.manual').evaluate((f) => (f as HTMLIFrameElement).contentWindow!.location.hash)).toBe('');
    await expect(page.getByRole('link', { name: 'Abrir em nova aba' })).toHaveAttribute('href', '/manual/index.html');
    expect(await page.locator('main img[src="x"]').count()).toBe(0);
    await erros.conferir();
  });

  test('telas de aviso não têm (?)', async ({ page }) => {
    await abrirLogado(page, sessao(), '/sem-acesso');
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ajuda desta tela' })).toHaveCount(0);
  });

  test('cabeçalhos: o manual pode ser embutido (SAMEORIGIN) e o app não (DENY)', async () => {
    const manual = await fetch(`${URLS.app}/manual/index.html`);
    expect(manual.status).toBe(200);
    expect(manual.headers.get('x-frame-options')?.toUpperCase()).toBe('SAMEORIGIN');
    const app = await fetch(`${URLS.app}/hoje`);
    expect(app.headers.get('x-frame-options')?.toUpperCase()).toBe('DENY');
  });

  test('@celular o (?) cabe na barra do celular e o modal abre na seção', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'só no projeto celular');
    await abrirLogado(page, sessao(), '/eventos');
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible();
    const ajuda = page.getByRole('button', { name: 'Ajuda desta tela' });
    await expect(ajuda).toBeVisible();
    await ajuda.click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(/Eventos/);
    await expect(painel(page).locator('mat-dialog-actions').getByRole('button', { name: 'Fechar' })).toBeVisible();
    // No celular a aba nova atrapalha mais do que ajuda: o link do rodapé some (Design D4).
    await expect(painel(page).locator('mat-dialog-actions').getByRole('link', { name: 'Abrir em nova aba' })).toBeHidden();
  });
});
