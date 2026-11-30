import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { email, unico } from '../../support/dados';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #85 (SPEC-072): tipo de evento "Outro" com nome livre (até 40 caracteres). O nome livre aparece no lugar do
 * rótulo em toda tela; "Outro" usa os campos padrão (um local, sem padrinhos). A agenda deixa de mostrar "QuinzeAnos".
 */
test.describe('tipo de evento "Outro" com nome livre', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('dono-outro');
  const outroEmail = email('outra-conta-outro');
  const nomeEvento = unico('Bodas Rosa e Luis');
  let dono: Api;
  let outra: Api;
  let contaId = '';
  let eventoId = '';

  const hojeIso = () => new Intl.DateTimeFormat('en-CA').format(new Date());
  const modal = (page: Page, titulo: string) => page.locator('mat-dialog-container').filter({ hasText: titulo });

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    outra = await Api.novoDono(outroEmail);
    // O id da conta da dona é o `sub` do token (vai na URL do formulário público de lead).
    const payload = JSON.parse(Buffer.from((dono.token ?? '').split('.')[1], 'base64url').toString());
    contaId = payload.organizer_id ?? payload.sub;
  });

  test('criar pelo diálogo: o campo aparece antes do nome, só há um local e o cabeçalho mostra o nome livre (critérios 1 e 4)', async ({ page }) => {
    const erros = vigiarErros(page);
    const urls: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/eventos');
    await page.getByRole('button', { name: 'Novo evento' }).click();
    const d = modal(page, 'Novo evento');

    await expect(d.locator('mat-chip-option')).toHaveText([/Casamento/, /15 anos/, /Aniversário/, /Corporativo/, /Formatura/, /Outro/]);
    await d.getByRole('option', { name: /Outro/ }).click();
    const tipo = d.getByLabel('Qual tipo de evento?');
    await expect(tipo).toBeVisible();
    await expect(d.getByText('0/40')).toBeVisible();
    // Os campos do "Outro": um local só, sem cerimônia.
    await expect(d.getByText('Local do evento')).toBeVisible();
    await expect(d.getByText(/Local da cerimônia/)).toHaveCount(0);

    // Sem o tipo digitado, não cria e avisa.
    await d.getByLabel('Nome do evento').fill(nomeEvento);
    await d.getByRole('button', { name: 'Criar evento' }).click();
    await expect(page.locator('.toast-erro')).toContainText('Informe o tipo do evento.');

    await tipo.fill('x'.repeat(45));
    await expect(tipo).toHaveValue('x'.repeat(40));
    await tipo.fill('Bodas de prata');
    await expect(d.getByText('14/40')).toBeVisible();
    await d.getByRole('button', { name: 'Criar evento' }).click();

    await expect(page).toHaveURL(/\/eventos\/[0-9a-f-]{36}/);
    eventoId = page.url().split('/eventos/')[1].split(/[/?#]/)[0];
    await expect(page.getByText(/Bodas de prata ·/)).toBeVisible();
    const salvo = await dono.ok('GET', `/api/v1/eventos/${eventoId}`);
    expect([salvo.tipo, salvo.tipoOutro]).toEqual(['Outro', 'Bodas de prata']);
    // O nome livre nunca vai para a URL.
    expect(urls.filter((u) => u.includes('Bodas') || u.includes(encodeURIComponent('Bodas')))).toEqual([]);
    await erros.conferir();
  });

  test('lista de eventos: o cartão mostra o nome livre e o filtro "Outro" traz só os "Outro" (critério 7)', async ({ page }) => {
    await dono.ok('POST', '/api/v1/eventos', { tipo: 'Aniversario', primeiroNome: unico('Festa do Joao'), data: '2030-08-10', recepcao: { nome: 'Salão' } });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/eventos');
    const linha = page.locator('tr').filter({ hasText: nomeEvento });
    await expect(linha).toContainText('Bodas de prata');
    await expect(linha).not.toContainText('Outro');

    await page.locator('.campo').filter({ hasText: 'Tipo' }).getByRole('combobox').click();
    await page.getByRole('option', { name: 'Outro', exact: true }).click();
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.locator('tr').filter({ hasText: nomeEvento })).toBeVisible();
    await expect(page.locator('tr').filter({ hasText: 'Festa do Joao' })).toHaveCount(0);
    const so = await dono.ok<any[]>('GET', '/api/v1/eventos?tipo=Outro');
    expect(so.map((e) => e.tipo)).toEqual(['Outro']);
  });

  test('editar: "Tipo do evento" com o valor salvo, um local só, sem padrinhos; trocar para "Chá revelação" grava e o tipo continua Outro (critérios 4 e 5)', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/eventos/${eventoId}`);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const d = modal(page, 'Editar evento');

    const tipo = d.getByLabel('Tipo do evento', { exact: true });
    await expect(tipo).toHaveValue('Bodas de prata');
    await expect(d.getByText('Aparece no lugar de "Outro" na lista e no evento.')).toBeVisible();
    await expect(d.getByRole('tab', { name: 'Local do evento' })).toBeVisible();
    await expect(d.getByRole('tab', { name: 'Cerimônia' })).toHaveCount(0);
    await d.getByRole('tab', { name: 'Detalhes' }).click();
    await expect(d.getByText('Início do evento')).toBeVisible();
    await expect(d.getByText('Padrinhos')).toHaveCount(0);

    // Vazio não grava: mesmo estando em outra aba, volta à primeira, marca o campo e mostra o erro.
    await d.getByRole('tab', { name: 'Informações gerais' }).click();
    await tipo.fill('');
    await d.getByRole('tab', { name: 'Detalhes' }).click();
    await d.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(d.getByRole('tab', { name: 'Informações gerais' })).toHaveAttribute('aria-selected', 'true');
    await expect(d.getByText('Informe o tipo do evento.')).toBeVisible();
    await expect(tipo).toBeFocused();

    await tipo.fill('Chá revelação');
    await d.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.toast-sucesso')).toContainText('Evento atualizado.');
    const salvo = await dono.ok('GET', `/api/v1/eventos/${eventoId}`);
    expect([salvo.tipo, salvo.tipoOutro]).toEqual(['Outro', 'Chá revelação']);
    await expect(page.getByText(/Chá revelação ·/)).toBeVisible();
    await erros.conferir();
  });

  test('agenda: o resumo mostra "15 anos" e não "QuinzeAnos", e o nome livre no "Outro" (critério 8)', async ({ page }) => {
    const erros = vigiarErros(page);
    const nomeDebutante = unico('Debut Ana');
    await dono.ok('POST', '/api/v1/eventos', { tipo: 'QuinzeAnos', primeiroNome: nomeDebutante, data: hojeIso(), hora: '19:00:00', recepcao: { nome: 'Salão' } });
    await dono.ok('PUT', `/api/v1/eventos/${eventoId}`, {
      nome: nomeEvento, tipoOutro: 'Chá revelação', primeiroNome: nomeEvento, data: hojeIso(), hora: '15:00:00', tags: [], salvarNaAgenda: true,
      cerimonia: {}, recepcao: { nome: 'Salão' },
    });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/agenda');

    await page.locator('.calendario-item.evento').filter({ hasText: nomeDebutante }).first().click();
    const resumo = modal(page, nomeDebutante);
    await expect(resumo.getByText('Evento · 15 anos')).toBeVisible();
    await expect(resumo.getByText('QuinzeAnos')).toHaveCount(0);
    await resumo.getByRole('button', { name: 'Fechar', exact: true }).last().click();

    await page.locator('.calendario-item.evento').filter({ hasText: nomeEvento }).first().click();
    await expect(modal(page, nomeEvento).getByText('Evento · Chá revelação')).toBeVisible();
    await erros.conferir();
  });

  test('oportunidade: "Outro" pede "Qual tipo de evento?"; o cartão mostra o nome livre (critério 9, lado da tela)', async ({ page }) => {
    const erros = vigiarErros(page);
    const nome = unico('Lead Bodas');
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/oportunidades');
    await page.getByRole('button', { name: 'Nova oportunidade' }).click();
    const d = modal(page, 'Nova oportunidade');
    await d.getByLabel('Nome', { exact: true }).nth(0).fill(nome);
    await d.getByLabel('Nome', { exact: true }).nth(1).fill('Marina Contato');
    await d.locator('.campo').filter({ has: page.locator('mat-label', { hasText: /^Tipo$/ }) }).getByRole('combobox').click();
    await page.getByRole('option', { name: 'Outro', exact: true }).click();
    const campo = d.getByLabel('Qual tipo de evento?');
    await expect(campo).toBeVisible();
    await expect(d.getByText('0/40')).toBeVisible();
    await campo.fill('Bodas de ouro');
    await expect(d.getByText('13/40')).toBeVisible();
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(d).toBeHidden();

    const lista = await dono.ok<any[]>('GET', '/api/v1/oportunidades');
    const criada = lista.find((o) => o.nome === nome);
    expect(criada, 'a oportunidade foi criada').toBeTruthy();
    expect([criada.tipoEvento, criada.tipoEventoOutro]).toEqual(['Outro', 'Bodas de ouro']);
    await page.reload();
    await expect(page.getByText(/Bodas de ouro/).first()).toBeVisible();
    await erros.conferir();
  });

  test('formulário público de lead: "Outro" pede o tipo; sem o texto não envia; com ele o lead nasce com o nome livre (critério 11)', async ({ page }) => {
    const erros = vigiarErros(page);
    const pedidos: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/public/leads/')) pedidos.push(r.url()); });
    await page.goto(`/lead/${contaId}`);
    await page.getByLabel('Seu nome').fill('Marina Teste');
    await page.locator('.campo').filter({ has: page.locator('mat-label', { hasText: /^Tipo de evento$/ }) }).getByRole('combobox').click();
    await page.getByRole('option', { name: 'Outro', exact: true }).click();
    const campo = page.getByLabel('Qual tipo de evento?');
    await expect(campo).toBeVisible();

    await page.waitForTimeout(3300); // o formulário descarta envio rápido demais
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.locator('.toast-erro')).toContainText('Informe o tipo do evento.');
    expect(pedidos).toEqual([]);

    await campo.fill('Chá revelação');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByText('Pedido enviado')).toBeVisible();
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).not.toContain('Ch');

    const lista = await dono.ok<any[]>('GET', '/api/v1/oportunidades');
    const lead = lista.find((o) => o.nome.includes('Chá revelação') && o.nome.includes('Marina Teste'));
    expect(lead, 'o lead nasce com o nome livre no nome').toBeTruthy();
    expect([lead.tipoEvento, lead.tipoEventoOutro]).toEqual(['Outro', 'Chá revelação']);
    await erros.conferir();
  });

  test('modelo de evento "Outro": a opção existe e a dica diz que vale para todos (critério 12, lado da tela)', async ({ page }) => {
    const modelo = await dono.ok<{ id: string }>('POST', '/api/v1/modelos', { nome: unico('Modelo Outro'), tipo: 'Outro' });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/modelos-evento/${modelo.id}`);
    await expect(page.getByText('Vale para todos os eventos do tipo Outro, qualquer que seja o nome.')).toBeVisible();
    await page.goto('/modelos-evento');
    await expect(page.locator('tr').filter({ hasText: 'Modelo Outro' })).toContainText('Outro');
  });

  test('regressão: casamento segue com cerimônia e recepção, e sem o campo do tipo livre', async ({ page }) => {
    const casamento = await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
      tipo: 'Casamento', primeiroNome: unico('Casamento Regressao'), data: '2030-06-20', cerimonia: { nome: 'Igreja' }, recepcao: { nome: 'Espaço' },
    });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/eventos/${casamento.id}`);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const d = modal(page, 'Editar evento');
    await expect(d.getByRole('tab', { name: 'Cerimônia' })).toBeVisible();
    await expect(d.getByRole('tab', { name: 'Recepção' })).toBeVisible();
    await expect(d.getByLabel('Tipo do evento', { exact: true })).toHaveCount(0);
  });

  test('permissão: outra conta leva 404 no evento "Outro" e não o vê na lista nem no filtro (critério 14)', async () => {
    expect((await outra.get(`/api/v1/eventos/${eventoId}`)).status).toBe(404);
    expect((await outra.chamar('PUT', `/api/v1/eventos/${eventoId}`, { nome: 'invadido', tipoOutro: 'x', primeiroNome: 'x' })).status).toBe(404);
    const lista = await outra.ok<any[]>('GET', '/api/v1/eventos?tipo=Outro');
    expect(lista).toEqual([]);
  });
});
