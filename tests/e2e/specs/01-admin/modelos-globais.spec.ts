import { test, expect } from '@playwright/test';
import { Api, ADMIN } from '../../support/api';
import { convidarAssistente, criarGrupo } from '../../support/cenario';
import { email, unico } from '../../support/dados';
import { abrirLogado, entrarPelaTela, vigiarErros } from '../../support/tela';

type Resumo = { tipo: string; id: string; nome: string; descricao: string | null };
type ModeloAdmin = { tipo: string; id: string; nome: string; publicado: boolean };

// SPEC-084: o Admin monta o modelo na conta vitrine e publica; a assinante vê e copia, nunca edita o original.
test.describe.serial('admin: modelos globais', () => {
  let admin: Api;
  let vitrineId: string;
  let dona: Api;
  let donaEmail: string;
  let outraDona: Api;

  const briefing = { nome: unico('Briefing Aralu'), id: '' };
  const mensagem = { nome: unico('Mensagem Aralu'), id: '' };

  /** O Admin operando como a conta vitrine: o mesmo pedido de uma conta, com o cabeçalho da conta. */
  const naVitrine = <T = any>(metodo: string, caminho: string, corpo?: unknown) =>
    admin.chamar<T>(metodo, caminho, corpo, { 'X-Aralu-Conta': vitrineId });

  const acervo = async (api: Api, tipo: string) => (await api.ok<Resumo[]>('GET', `/api/v1/modelos-globais?tipo=${tipo}`)).map((item) => item.id);

  test.beforeAll(async () => {
    admin = await Api.admin();
    donaEmail = email('dona-globais');
    dona = await Api.novoDono(donaEmail);
    outraDona = await Api.novoDono(email('outra-dona-globais'));
  });

  test('a conta vitrine existe, não aparece na lista de contas e o Admin cria modelos nela', async () => {
    const catalogo = await admin.ok<{ contaVitrineId: string; modelos: ModeloAdmin[] }>('GET', '/api/v1/admin/modelos-globais');
    vitrineId = catalogo.contaVitrineId;
    expect(vitrineId).toBeTruthy();

    const contas = await admin.ok<{ id: string }[]>('GET', '/api/v1/admin/usuarios');
    expect(contas.map((conta) => conta.id)).not.toContain(vitrineId);

    const criado = await naVitrine<{ id: string }>('POST', '/api/v1/modelos-briefing', {
      nome: briefing.nome,
      secoes: [{ titulo: 'O casal', perguntas: [{ enunciado: 'Como vocês se conheceram?' }] }],
    });
    expect(criado.status, JSON.stringify(criado.corpo)).toBeLessThan(300);
    briefing.id = criado.corpo.id;

    const outro = await naVitrine<{ id: string }>('POST', '/api/v1/modelos-mensagens', { nome: mensagem.nome, texto: 'Olá, {{nome_convidados}}!' });
    expect(outro.status, JSON.stringify(outro.corpo)).toBeLessThan(300);
    mensagem.id = outro.corpo.id;

    const depois = await admin.ok<{ modelos: ModeloAdmin[] }>('GET', '/api/v1/admin/modelos-globais');
    expect(depois.modelos.find((item) => item.id === briefing.id)).toMatchObject({ tipo: 'briefing', publicado: false });
  });

  test('rascunho não aparece, não abre e não clona para a assinante', async () => {
    expect(await acervo(dona, 'briefing')).not.toContain(briefing.id);
    expect((await dona.get(`/api/v1/modelos-globais/briefing/${briefing.id}`)).status).toBe(404);
    expect((await dona.post(`/api/v1/modelos-globais/briefing/${briefing.id}/clonar`)).status).toBe(404);
  });

  test('só o Admin publica e despublica (API e tela)', async ({ page }) => {
    expect((await dona.get('/api/v1/admin/modelos-globais')).status).toBe(403);
    expect((await dona.put(`/api/v1/admin/modelos-globais/briefing/${briefing.id}`, { descricao: 'x' })).status).toBe(403);
    expect((await dona.delete(`/api/v1/admin/modelos-globais/briefing/${briefing.id}`)).status).toBe(403);

    await entrarPelaTela(page, donaEmail, 'Senha-E2E-2026!');
    await page.goto('/admin/modelos-globais');
    await expect(page).not.toHaveURL(/\/admin\/modelos-globais/);
  });

  test('Admin publica pela tela, com descrição', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, ADMIN.email, ADMIN.senha);
    await page.goto('/admin/modelos-globais');

    const linha = page.getByRole('row').filter({ hasText: briefing.nome });
    await expect(linha).toContainText('Rascunho');
    await linha.getByRole('button', { name: 'Publicar' }).click();

    const modal = page.getByRole('dialog');
    await expect(modal).toContainText('passa a aparecer para todas as assinantes');
    await modal.getByLabel('Descrição').fill('Primeira conversa com o casal.');
    await modal.getByRole('button', { name: 'Publicar' }).click();

    await expect(page.locator('.toast-sucesso')).toContainText('Modelo publicado para todas as assinantes.');
    await expect(linha).toContainText('Publicado em');
    await expect(linha).toContainText('Primeira conversa com o casal.');
    await expect(linha.getByRole('button', { name: 'Despublicar' })).toBeVisible();
    await erros.conferir();
  });

  test('"Criar ou editar" leva o Admin à tela do tipo, operando a conta vitrine', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, ADMIN.email, ADMIN.senha);
    await page.goto('/admin/modelos-globais');

    const grupo = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Modelos de Briefing' }) });
    await grupo.getByRole('button', { name: 'Criar ou editar' }).click();

    await expect(page).toHaveURL(/\/modelos-briefing/);
    await expect(page.getByRole('note')).toContainText('Você está editando os modelos globais da plataforma.');
    // A lista é a da vitrine: o modelo aparece como modelo comum, editável, e não como acervo.
    await expect(page.getByRole('row').filter({ hasText: briefing.nome })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Modelos Aralu' })).toHaveCount(0);
    await erros.conferir();
  });

  test('a assinante lê o publicado, mas as rotas da conta não o enxergam', async () => {
    expect(await acervo(dona, 'briefing')).toContain(briefing.id);
    const lido = await dona.ok<{ nome: string; secoes: { perguntas: { enunciado: string }[] }[] }>('GET', `/api/v1/modelos-globais/briefing/${briefing.id}`);
    expect(lido.nome).toBe(briefing.nome);
    expect(lido.secoes[0].perguntas[0].enunciado).toBe('Como vocês se conheceram?');

    expect((await dona.get(`/api/v1/modelos-briefing/${briefing.id}`)).status).toBe(404);
    expect((await dona.put(`/api/v1/modelos-briefing/${briefing.id}`, { nome: 'Invadido', secoes: [] })).status).toBe(404);
    expect((await dona.delete(`/api/v1/modelos-briefing/${briefing.id}`)).status).toBe(404);
    expect((await dona.post(`/api/v1/modelos-briefing/${briefing.id}/clonar`)).status).toBe(404);

    // O modelo que segue rascunho continua invisível.
    expect(await acervo(dona, 'mensagem')).not.toContain(mensagem.id);
  });

  test('a assinante vê o acervo na tela, abre em somente leitura e copia para a conta', async ({ page }) => {
    const erros = vigiarErros(page);
    await abrirLogado(page, { token: dona.token!, email: donaEmail, papeis: ['Organizer'] }, '/modelos-briefing');

    const secao = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Modelos Aralu' }) });
    await expect(secao).toContainText(briefing.nome);
    await expect(secao).toContainText('Primeira conversa com o casal.');

    // O ambiente pode ter modelos publicados por outra rodada: abre o desta.
    await secao.getByRole('listitem').filter({ hasText: briefing.nome }).getByRole('button', { name: 'Ver' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toContainText('só para leitura');
    await expect(modal).toContainText('Como vocês se conheceram?');
    await expect(modal.getByRole('textbox')).toHaveCount(0);
    await expect(modal.getByRole('button', { name: /Salvar|Excluir/ })).toHaveCount(0);

    await modal.getByRole('button', { name: 'Usar este modelo' }).click();
    await expect(page.locator('.toast-sucesso')).toContainText('Modelo copiado para a sua conta. Você pode editar à vontade.');
    await expect(page.locator('table').getByRole('row').filter({ hasText: briefing.nome })).toBeVisible();
    await erros.conferir();
  });

  test('a cópia é da assinante: outra conta não vê, e mexer nela não muda o original', async () => {
    const meus = await dona.ok<{ id: string; nome: string }[]>('GET', '/api/v1/modelos-briefing');
    const copia = meus.find((item) => item.nome === briefing.nome)!;
    expect(copia, 'a cópia feita pela tela').toBeTruthy();
    expect(copia.id).not.toBe(briefing.id);

    expect((await outraDona.get(`/api/v1/modelos-briefing/${copia.id}`)).status).toBe(404);
    expect((await naVitrine('GET', `/api/v1/modelos-briefing/${copia.id}`)).status).toBe(404);

    // A segunda cópia na mesma conta ganha " (2)"; a outra conta copia com o nome original.
    const segunda = await dona.ok<{ nome: string }>('POST', `/api/v1/modelos-globais/briefing/${briefing.id}/clonar`);
    expect(segunda.nome).toBe(`${briefing.nome} (2)`);
    const daOutra = await outraDona.ok<{ nome: string }>('POST', `/api/v1/modelos-globais/briefing/${briefing.id}/clonar`);
    expect(daOutra.nome).toBe(briefing.nome);

    await dona.ok('PUT', `/api/v1/modelos-briefing/${copia.id}`, {
      nome: `${briefing.nome} da casa`,
      secoes: [{ titulo: 'Outra seção', perguntas: [{ enunciado: 'Pergunta só minha' }] }],
    });
    await dona.ok('DELETE', `/api/v1/modelos-briefing/${copia.id}`);
    const original = await outraDona.ok<{ nome: string; secoes: { titulo: string }[] }>('GET', `/api/v1/modelos-globais/briefing/${briefing.id}`);
    expect(original.nome).toBe(briefing.nome);
    expect(original.secoes[0].titulo).toBe('O casal');
  });

  test('assistente só com Ver enxerga o acervo sem copiar; sem o módulo, nem enxerga', async ({ page }) => {
    const soVer = await criarGrupo(dona, 'So ver modelos', { Modelos: 'Ver' });
    const leitora = await convidarAssistente(dona, soVer.id, 'leitora-globais');
    expect(await acervo(leitora.api, 'briefing')).toContain(briefing.id);
    expect((await leitora.api.get(`/api/v1/modelos-globais/briefing/${briefing.id}`)).status).toBe(200);
    expect((await leitora.api.post(`/api/v1/modelos-globais/briefing/${briefing.id}/clonar`)).status).toBe(403);

    const semModelos = await criarGrupo(dona, 'Sem modelos', { Clientes: 'Editar' });
    const semAcesso = await convidarAssistente(dona, semModelos.id, 'sem-modelos-globais');
    expect(await acervo(semAcesso.api, 'briefing')).toEqual([]);
    expect((await semAcesso.api.get(`/api/v1/modelos-globais/briefing/${briefing.id}`)).status).toBe(403);
    expect((await semAcesso.api.post(`/api/v1/modelos-globais/briefing/${briefing.id}/clonar`)).status).toBe(403);
    // Contrato é só do Dono, com qualquer grupo.
    expect((await leitora.api.get('/api/v1/modelos-globais?tipo=contrato')).corpo).toEqual([]);

    const erros = vigiarErros(page);
    await entrarPelaTela(page, leitora.email, 'Senha-E2E-2026!');
    await page.goto('/modelos-briefing');
    const secao = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Modelos Aralu' }) });
    await expect(secao).toContainText(briefing.nome);
    await expect(secao.getByRole('listitem').filter({ hasText: briefing.nome }).getByRole('button', { name: 'Ver' })).toBeVisible();
    await expect(secao.getByRole('button', { name: 'Usar este modelo' })).toHaveCount(0);
    await erros.conferir();
  });

  test('despublicar tira do acervo e as cópias ficam; excluir na vitrine limpa o catálogo', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, ADMIN.email, ADMIN.senha);
    await page.goto('/admin/modelos-globais');
    const linha = page.getByRole('row').filter({ hasText: briefing.nome });
    await linha.getByRole('button', { name: 'Despublicar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Despublicar' }).click();
    await expect(page.locator('.toast-sucesso')).toContainText('Modelo despublicado.');
    await expect(linha).toContainText('Rascunho');
    await erros.conferir();

    expect(await acervo(dona, 'briefing')).not.toContain(briefing.id);
    expect((await dona.post(`/api/v1/modelos-globais/briefing/${briefing.id}/clonar`)).status).toBe(404);
    const daOutra = await outraDona.ok<{ nome: string }[]>('GET', '/api/v1/modelos-briefing');
    expect(daOutra.map((item) => item.nome)).toContain(briefing.nome);

    // Publicado e depois excluído na vitrine: some do acervo e do catálogo do Admin.
    await admin.ok('PUT', `/api/v1/admin/modelos-globais/mensagem/${mensagem.id}`, { descricao: null });
    expect(await acervo(dona, 'mensagem')).toContain(mensagem.id);
    expect((await naVitrine('DELETE', `/api/v1/modelos-mensagens/${mensagem.id}`)).status).toBeLessThan(300);
    expect(await acervo(dona, 'mensagem')).not.toContain(mensagem.id);
    const catalogo = await admin.ok<{ modelos: ModeloAdmin[] }>('GET', '/api/v1/admin/modelos-globais');
    expect(catalogo.modelos.map((item) => item.id)).not.toContain(mensagem.id);
  });
});
