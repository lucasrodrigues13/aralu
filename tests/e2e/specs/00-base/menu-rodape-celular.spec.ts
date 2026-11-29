import { test, expect } from '@playwright/test';

// Menu sobreposto no celular: o rodapé ("Conectado como" e Sair) não pode ficar atrás da barra inferior (review de design do #91).
import { Api } from '../support/api';
import { email } from '../support/dados';
import { abrirLogado } from '../support/tela';

test('rodapé do menu fica acima da barra inferior no celular', async ({ page }) => {
  const e = email('dono-medir');
  const dono = await Api.novoDono(e);
  await page.setViewportSize({ width: 360, height: 740 });
  await abrirLogado(page, { token: dono.token!, email: e, papeis: ['Organizer'] }, '/tarefas');
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  const sair = page.locator('mat-sidenav').getByRole('button', { name: /Sair/ });
  await sair.waitFor();
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const s = document.querySelector('mat-sidenav button[aria-label^="Sair"]')!.getBoundingClientRect();
    const b = document.querySelector('.barra-inferior')!.getBoundingClientRect();
    return { sairBase: Math.round(s.bottom), topoBarra: Math.round(b.top), alturaJanela: window.innerHeight };
  });
  expect(m.sairBase).toBeLessThanOrEqual(m.topoBarra);
});
