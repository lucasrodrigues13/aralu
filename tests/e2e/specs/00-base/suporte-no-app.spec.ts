import { test, expect } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { criarGrupo, convidarAssistente } from '../../support/cenario';
import { email } from '../../support/dados';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/** Card #98 (SPEC-078 D3 e proposta 7 aprovada): suporte só por e-mail, à mão dentro do app. */
const SUPORTE = 'suporte@aralu.com.br';

test.describe('app: suporte por e-mail à mão', () => {
  test('menu da conta tem "Falar com o suporte" (mailto) para a dona e para a assistente', async ({ page }) => {
    const erros = vigiarErros(page);
    const donoEmail = email('dono-suporte');
    const dono = await Api.novoDono(donoEmail);
    const grupo = await criarGrupo(dono, 'Suporte menu', { Tarefas: 'Editar' });
    const assistente = await convidarAssistente(dono, grupo.id, 'suporte-menu');

    for (const conta of [donoEmail, assistente.email]) {
      await entrarPelaTela(page, conta, SENHA_PADRAO);
      await page.getByRole('button', { name: 'Menu da conta' }).click();
      const item = page.getByRole('menuitem', { name: 'Falar com o suporte' });
      await expect(item).toBeVisible();
      await expect(item).toHaveAttribute('href', `mailto:${SUPORTE}`);
      // Fica depois de "Minha conta" e antes de "Sair".
      const itens = await page.getByRole('menuitem').allInnerTexts();
      // O ícone não entra mais no texto do item (Phosphor por classe, sem o nome escrito).
      const nomes = itens.map((texto) => texto.trim());
      expect(nomes.findIndex((n) => n.includes('Falar com o suporte'))).toBe(nomes.findIndex((n) => n.includes('Minha conta')) + 1);
      await page.keyboard.press('Escape');
      await page.evaluate(() => sessionStorage.clear());
      await page.context().clearCookies();
    }
    await erros.conferir();
  });

  test('tela Assinatura e Manual de uso mostram a linha com o e-mail de suporte', async ({ page }) => {
    const erros = vigiarErros(page);
    const donoEmail = email('dono-suporte-linha');
    await Api.novoDono(donoEmail);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);

    await page.goto('/configuracoes/assinatura');
    const linhaCobranca = page.getByText('Dúvidas sobre a cobrança? Escreva para');
    await expect(linhaCobranca).toBeVisible();
    await expect(page.getByRole('link', { name: SUPORTE })).toHaveAttribute('href', `mailto:${SUPORTE}`);
    // O link é sublinhado: só a cor não basta para quem enxerga pouco (contraste abaixo de 3:1).
    await expect(page.getByRole('link', { name: SUPORTE })).toHaveCSS('text-decoration-line', 'underline');

    await page.goto('/ajuda');
    await expect(page.getByText('Dúvidas? Escreva para')).toBeVisible();
    await expect(page.getByRole('link', { name: SUPORTE })).toHaveAttribute('href', `mailto:${SUPORTE}`);
    await expect(page.getByRole('link', { name: SUPORTE })).toHaveCSS('text-decoration-line', 'underline');
    await erros.conferir();
  });
});
