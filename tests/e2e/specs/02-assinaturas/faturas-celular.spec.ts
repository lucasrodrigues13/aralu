import { test, expect } from '@playwright/test';
import { Api, SENHA_PADRAO, estadoAsaas, webhookAsaas } from '../support/api';
import { cpf, email } from '../support/dados';
import { planoPedido } from '../support/fabricas';
import { entrarPelaTela } from '../support/tela';
import { URLS } from '../playwright.config';

// Review de design do #94: os títulos Vencimento e Valor das faturas não quebram no meio a 360px.
test('cabeçalho Vencimento e Valor numa linha só a 360px', async ({ page }) => {
  const admin = await Api.admin();
  const planoId = (await admin.ok<{ id: string }>('POST', '/api/v1/admin/planos', planoPedido('Medir', 149, [], 42))).id;
  const conta = email('medir-fat');
  const dono = await Api.novoDono(conta);
  await dono.ok('POST', '/api/v1/assinatura/assinar', { documento: cpf(), nomeCobranca: 'Assessoria E2E', formaPagamento: 'Pix', planoId });
  const assinatura = (await estadoAsaas()).assinaturas.at(-1)!;
  const cobranca = (await estadoAsaas()).cobrancas.filter((c) => c.subscription === assinatura.id).at(-1)!;
  await fetch(`${URLS.asaas}/_cobrancas/${cobranca.id}/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'CONFIRMED' }) });
  await webhookAsaas('PAYMENT_CONFIRMED', { ...cobranca, status: 'CONFIRMED' });
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarPelaTela(page, conta, SENHA_PADRAO);
  await page.goto('/configuracoes/assinatura');
  await expect(page.getByRole('columnheader', { name: 'Vencimento' })).toBeVisible();
  const m = await page.evaluate(() => {
    const linhas = (rotulo: string) => {
      const th = Array.from(document.querySelectorAll('th')).find((t) => t.textContent?.trim() === rotulo)!;
      const r = document.createRange(); r.selectNodeContents(th);
      return { linhas: new Set(Array.from(r.getClientRects()).map((x) => Math.round(x.top))).size, espaco: getComputedStyle(th).whiteSpace };
    };
    return { vencimento: linhas('Vencimento'), valor: linhas('Valor'), rolagem: document.documentElement.scrollWidth, janela: window.innerWidth };
  });
  expect(m.vencimento.linhas).toBe(1);
  expect(m.valor.linhas).toBe(1);
  expect(m.rolagem).toBeLessThanOrEqual(m.janela);
});
