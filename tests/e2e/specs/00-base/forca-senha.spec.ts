import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { criarGrupo, convidarAssistente } from '../../support/cenario';
import { email } from '../../support/dados';
import { mailpit } from '../../support/mailpit';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #92 (SPEC-076): indicador fraca/média/forte e legenda nas quatro telas que criam senha. A avaliação é
 * local: a senha só vai ao servidor no envio do formulário.
 */
test.describe('força da senha nas telas que criam senha', () => {
  const nivel = (page: Page) => page.locator('app-forca-senha [aria-live="polite"]');

  /** Guarda toda requisição que leve a senha em URL ou corpo. */
  function vigiarSenha(page: Page, trechos: string[]) {
    const vazou: string[] = [];
    page.on('request', (r) => {
      const conteudo = `${r.url()} ${r.postData() ?? ''}`;
      if (trechos.some((trecho) => conteudo.includes(trecho))) vazou.push(`${r.method()} ${new URL(r.url()).pathname}`);
    });
    return vazou;
  }

  test('cadastro: fraca, média e forte; senha fraca não chama a API; a senha não sai antes do envio', async ({ page }) => {
    const erros = vigiarErros(page);
    const conta = email('forca');
    const pedidosDeCadastro: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/api/v1/conta/cadastro')) pedidosDeCadastro.push(r.method());
    });
    const vazou = vigiarSenha(page, ['Aralu2026', 'minhacasaazul', 'ceu-de-junho-42']);

    await page.goto('/cadastro');
    await page.getByLabel('E-mail').fill(conta);
    const senha = page.getByLabel('Senha', { exact: true });

    // Só o medidor e a lista "Regras da senha": nenhuma dica nem exemplo de senha.
    await expect(page.locator('app-forca-senha')).toContainText('Regras da senha');
    await expect(page.locator('app-forca-senha')).toContainText('Mínimo de 10 caracteres');
    await expect(page.locator('app-forca-senha')).not.toContainText(/dica|ceu-de-junho|junte/i);
    await expect(nivel(page)).toHaveText('');

    await senha.fill('Aralu2026!');
    await expect(nivel(page)).toHaveText('Fraca: ainda não pode ser usada.');
    await expect(page.locator('app-forca-senha li').filter({ hasText: 'Não ser fácil de adivinhar' })).toContainText('Falta:');
    await expect(page.locator('app-forca-senha')).not.toContainText('Palavra comum ou de casamento');

    await senha.fill('minhacasaazul');
    await expect(nivel(page)).toHaveText('Média: pode ser usada.');
    await senha.fill('ceu-de-junho-42');
    await expect(nivel(page)).toHaveText('Forte.');

    // Critério 3: senha igual à parte antes do @ do e-mail.
    await senha.fill(conta.split('@')[0]);
    await expect(nivel(page)).toHaveText('Fraca: ainda não pode ser usada.');
    await expect(page.locator('app-forca-senha li').filter({ hasText: 'Diferente do seu e-mail' })).toContainText('Falta:');

    // Critério 4: senha fraca não chama a API.
    await senha.fill('Aralu2026!');
    await page.getByLabel('Confirme a senha').fill('Aralu2026!');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByText('A senha ainda é fraca. Veja o que falta abaixo.')).toBeVisible();
    expect(pedidosDeCadastro).toEqual([]);

    // Critério 10: nada com a senha foi enviado antes do formulário (e aqui ele nem foi enviado).
    expect(vazou).toEqual([]);
    await erros.conferir();
  });

  test('cadastro: se o servidor recusar, a mensagem dele aparece no campo da senha', async ({ page }) => {
    await page.route('**/api/v1/conta/cadastro', (rota) =>
      rota.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'validacao', message: 'Essa senha está entre as mais usadas. Junte três ou mais palavras.', motivo: 'comum' }),
      }));
    await page.goto('/cadastro');
    await page.getByLabel('E-mail').fill(email('recusa'));
    await page.getByLabel('Senha', { exact: true }).fill('ceu-de-junho-42');
    await page.getByLabel('Confirme a senha').fill('ceu-de-junho-42');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.locator('mat-error')).toContainText('Essa senha está entre as mais usadas. Junte três ou mais palavras.');
    await expect(page).toHaveURL(/\/cadastro/);
  });

  test('redefinir senha: confere o link sem gastá-lo, mostra o e-mail, barra a senha igual ao e-mail e depois redefine', async ({ page }) => {
    const erros = vigiarErros(page);
    const conta = email('redefine');
    await Api.novoDono(conta);
    await new Api().ok('POST', '/api/v1/conta/esqueci-senha', { email: conta });
    const mensagem = await mailpit.esperar(conta, /senha/i);
    const link = mailpit.link(mensagem, '/redefinir-senha');

    const verificacoes: { url: string; corpo: string }[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/redefinir-senha/verificar')) verificacoes.push({ url: r.url(), corpo: r.postData() ?? '' });
    });
    const vazou = vigiarSenha(page, ['Nova-Senha-92', 'ceu-de-junho']);

    await page.goto(link);
    await expect(page.getByText(`Crie a nova senha da conta ${conta}.`)).toBeVisible();
    expect(verificacoes.length).toBe(1);
    expect(Object.keys(JSON.parse(verificacoes[0].corpo)).sort()).toEqual(['token', 'usuarioId']);

    const nova = page.getByLabel(/nova senha/i).first();
    await nova.fill(conta.split('@')[0]);
    await expect(nivel(page)).toHaveText('Fraca: ainda não pode ser usada.');
    await expect(page.locator('app-forca-senha li').filter({ hasText: 'Diferente do seu e-mail' })).toContainText('Falta:');

    // O link continua valendo depois de verificado: recarrega e redefine com uma senha boa.
    await page.reload();
    await expect(page.getByText(`Crie a nova senha da conta ${conta}.`)).toBeVisible();
    const boa = 'Nova-Senha-92-ceu-de-junho';
    await page.getByLabel(/nova senha/i).first().fill(boa);
    await expect(nivel(page)).toHaveText('Forte.');
    await page.getByLabel(/confirm/i).fill(boa);
    await page.getByRole('button', { name: /salvar senha/i }).click();
    await expect(page.getByText(/redefinida/i)).toBeVisible();

    expect((await new Api().post('/api/v1/conta/entrar', { email: conta, senha: boa })).status).toBe(200);
    // A senha só aparece no corpo do envio final, nunca na URL nem na verificação.
    expect(vazou.filter((linha) => !linha.endsWith('/api/v1/conta/redefinir-senha'))).toEqual([]);
    await erros.conferir();
  });

  test('redefinir senha: link inválido avisa antes de digitar e oferece pedir um novo (critério 8)', async ({ page }) => {
    const erros = vigiarErros(page);
    await page.goto(`/redefinir-senha?usuarioId=${crypto.randomUUID()}&token=token-que-nao-vale`);

    await expect(page.getByText('Este link não vale mais')).toBeVisible();
    await expect(page.getByText('O link é inválido ou expirou.')).toBeVisible();
    await expect(page.getByLabel(/nova senha/i)).toHaveCount(0);
    await page.getByRole('link', { name: 'Pedir novo link' }).click();
    await expect(page).toHaveURL(/\/esqueci-senha/);
    await erros.conferir();
  });

  test('convite: mostra o e-mail, barra a senha fraca e cria a senha; convite inválido avisa antes de digitar', async ({ page }) => {
    const erros = vigiarErros(page);
    const dono = await Api.novoDono(email('dono-convite'));
    const grupo = await criarGrupo(dono, 'Convite senha', { Tarefas: 'Editar' });
    const conta = email('convidada');
    await dono.ok('POST', '/api/v1/equipe', { nome: 'Convidada', email: conta, celular: '11988887777', tipo: 'Membro', grupoId: grupo.id });
    const mensagem = await mailpit.esperar(conta, /convite|equipe|acesso/i);
    const link = mailpit.link(mensagem, '/convite');

    await page.goto(link);
    await expect(page.getByText(`Crie sua senha para entrar com ${conta}.`)).toBeVisible();
    await page.getByLabel('Senha', { exact: true }).fill(conta.split('@')[0]);
    await expect(nivel(page)).toHaveText('Fraca: ainda não pode ser usada.');
    await page.getByLabel('Confirme a senha').fill(conta.split('@')[0]);
    await page.getByRole('button', { name: 'Criar senha' }).click();
    await expect(page.getByText('A senha ainda é fraca. Veja o que falta abaixo.')).toBeVisible();

    await page.getByLabel('Senha', { exact: true }).fill('ceu-de-junho-42');
    await expect(nivel(page)).toHaveText('Forte.');
    await page.getByLabel('Confirme a senha').fill('ceu-de-junho-42');
    await page.getByRole('button', { name: 'Criar senha' }).click();
    await expect(page.getByText('Senha criada')).toBeVisible();

    // O convite já foi aceito: abrir o link de novo avisa antes de qualquer digitação.
    await page.goto(link);
    await expect(page.getByText('Este convite não vale mais')).toBeVisible();
    await expect(page.getByText('Este convite expirou. Peça um novo ao responsável pela conta.')).toBeVisible();
    await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
    await erros.conferir();
  });

  test('minha conta: a legenda usa o e-mail da assistente e a troca de senha exige senha que o servidor aceita', async ({ page }) => {
    const erros = vigiarErros(page);
    const dono = await Api.novoDono(email('dono-conta'));
    const grupo = await criarGrupo(dono, 'Conta senha', { Tarefas: 'Editar' });
    const assistente = await convidarAssistente(dono, grupo.id, 'conta-senha');

    await entrarPelaTela(page, assistente.email, SENHA_PADRAO);
    await page.goto('/conta');
    const nova = page.getByLabel('Nova senha', { exact: true });
    await nova.fill(assistente.email.split('@')[0]);
    await expect(nivel(page)).toHaveText('Fraca: ainda não pode ser usada.');
    await expect(page.locator('app-forca-senha li').filter({ hasText: 'Diferente do seu e-mail' })).toContainText('Falta:');

    await page.getByLabel('Senha atual').fill(SENHA_PADRAO);
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await expect(page.getByText('A senha ainda é fraca. Veja o que falta abaixo.')).toBeVisible();

    await nova.fill('ceu-de-junho-42');
    await expect(nivel(page)).toHaveText('Forte.');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await expect(page.locator('.toast-sucesso')).toContainText('Senha alterada.');
    await expect(page).toHaveURL(/\/entrar/);
    await erros.conferir();
  });
});
