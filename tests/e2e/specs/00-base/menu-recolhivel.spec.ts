import { test, expect, type Page } from '@playwright/test';
import { SENHA_PADRAO, Api } from '../../support/api';
import { email } from '../../support/dados';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

// SPEC-077: menu lateral recolhível. Largura fixa de 288 px expandido e 80 px recolhido, escolha lembrada neste navegador.
const CHAVE = 'aralu.menu.recolhido';

test.describe.serial('menu lateral recolhível', () => {
  let conta: string;

  test.beforeAll(async () => {
    conta = email('menu');
    await Api.novoDono(conta);
  });

  const menu = (page: Page) => page.locator('mat-sidenav');
  const larguraMenu = async (page: Page) => Math.round((await menu(page).boundingBox())!.width);
  const botao = (page: Page, nome: 'Recolher menu' | 'Expandir menu') => page.getByRole('button', { name: nome });
  const semRolagemLateral = (page: Page) =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

  async function entrar(page: Page, largura: number, alt = 900) {
    await page.setViewportSize({ width: largura, height: alt });
    await entrarPelaTela(page, conta, SENHA_PADRAO);
    await expect(page).toHaveURL(/\/hoje/);
    if (largura >= 960) await expect(menu(page)).toBeVisible();
  }

  test('1440 px: abre expandido com 288 px, recolhe, lembra depois de recarregar e expande de volta', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrar(page, 1440);

    await expect(botao(page, 'Recolher menu')).toHaveAttribute('aria-expanded', 'true');
    await expect(botao(page, 'Recolher menu')).toHaveAttribute('aria-controls', 'menu-principal');
    await expect.poll(() => larguraMenu(page)).toBe(288);
    await expect(menu(page).getByRole('link', { name: 'Hoje', exact: true })).toContainText('Hoje');

    await botao(page, 'Recolher menu').click();
    await expect(botao(page, 'Expandir menu')).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => larguraMenu(page)).toBe(80);
    expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE)).toBe('sim');
    expect(await semRolagemLateral(page)).toBe(true);

    await page.reload();
    await expect(botao(page, 'Expandir menu')).toBeVisible();
    await expect.poll(() => larguraMenu(page)).toBe(80);

    await botao(page, 'Expandir menu').click();
    await expect.poll(() => larguraMenu(page)).toBe(288);
    expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE)).toBe('nao');
    await erros.conferir();
  });

  test('recolhido: nenhum item some, o nome acessível continua e o tooltip aparece no foco', async ({ page }) => {
    await entrar(page, 1440);
    const links = menu(page).locator('a.menu-list-item, .menu-list-item');
    await page.evaluate((c) => localStorage.setItem(c, 'nao'), CHAVE);
    await page.reload();
    await expect(botao(page, 'Recolher menu')).toBeVisible();
    const expandidos = await links.evaluateAll((els) => els.map((e) => e.querySelector('.hide-menu')?.textContent?.trim()));

    await botao(page, 'Recolher menu').click();
    await expect.poll(() => larguraMenu(page)).toBe(80);
    const recolhidos = await links.evaluateAll((els) => els.map((e) => e.querySelector('.hide-menu')?.textContent?.trim()));
    expect(recolhidos).toEqual(expandidos);
    expect(recolhidos.length).toBeGreaterThan(10);
    await expect(menu(page).getByRole('link', { name: 'Hoje', exact: true })).toBeVisible();
    await expect(menu(page).locator('.nav-caption')).toHaveCount(0);

    // Tooltip pelo mouse e pelo teclado (o Material só abre no foco vindo do teclado).
    await menu(page).getByRole('link', { name: 'Hoje', exact: true }).hover();
    await expect(page.locator('.mat-mdc-tooltip')).toContainText('Hoje');
    await page.mouse.move(700, 500);
    await botao(page, 'Expandir menu').focus();
    await page.keyboard.press('Tab');
    await expect(menu(page).getByRole('link', { name: 'Hoje', exact: true })).toBeFocused();
    await expect(page.locator('.mat-mdc-tooltip')).toContainText('Hoje');
  });

  test('teclado: Enter e Espaço no botão alternam e o foco fica nele', async ({ page }) => {
    await entrar(page, 1440);
    await page.evaluate((c) => localStorage.setItem(c, 'nao'), CHAVE);
    await page.reload();

    await botao(page, 'Recolher menu').focus();
    await page.keyboard.press('Enter');
    await expect(botao(page, 'Expandir menu')).toBeFocused();
    await expect.poll(() => larguraMenu(page)).toBe(80);
    await page.keyboard.press('Space');
    await expect(botao(page, 'Recolher menu')).toBeFocused();
    await expect.poll(() => larguraMenu(page)).toBe(288);
  });

  test('1024 px sem preferência: abre recolhido e a tela não ganha rolagem lateral', async ({ page }) => {
    await entrar(page, 1024, 768);
    await page.evaluate((c) => localStorage.removeItem(c), CHAVE);
    await page.reload();

    await expect(botao(page, 'Expandir menu')).toBeVisible();
    await expect.poll(() => larguraMenu(page)).toBe(80);
    expect(await semRolagemLateral(page)).toBe(true);
    await page.goto('/tarefas');
    await expect(page.getByText('Tarefas de todos os eventos da assessoria.')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
  });

  test('1024 px com a preferência "nao": abre expandido e a tela continua sem rolagem lateral', async ({ page }) => {
    await entrar(page, 1024, 768);
    await page.evaluate((c) => localStorage.setItem(c, 'nao'), CHAVE);
    await page.goto('/tarefas');

    await expect(botao(page, 'Recolher menu')).toBeVisible();
    await expect.poll(() => larguraMenu(page)).toBe(288);
    await expect(page.getByText('Tarefas de todos os eventos da assessoria.')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
  });

  test('celular @celular: o menu é sobreposto, sem botão Recolher, e a preferência é ignorada', async ({ page }) => {
    await entrar(page, 412, 915);
    await page.evaluate((c) => localStorage.setItem(c, 'sim'), CHAVE);
    await page.reload();

    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Recolher menu' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Expandir menu' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await expect(menu(page).getByRole('link', { name: 'Hoje', exact: true })).toContainText('Hoje');
    await expect.poll(() => larguraMenu(page)).toBeGreaterThan(200);
    expect(await semRolagemLateral(page)).toBe(true);
  });
});
