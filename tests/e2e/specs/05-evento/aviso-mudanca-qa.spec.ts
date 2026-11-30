import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { convidarAssistente, criarGrupo } from '../../support/cenario';
import { email, unico } from '../../support/dados';
import { mailpit } from '../../support/mailpit';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * QA do card #83 (aviso de mudança de data, horário ou local), além do spec do dev (aviso-mudanca.spec.ts):
 * aniversário com 1 local, casamento com 2 locais, evento sem cliente com e-mail, recado grande/HTML,
 * permissão entre contas e como Assistant, e nenhum dado de cliente em URL.
 */
const assunto = /Mudança no evento/;
const SCRIPT = '<script>alert(1)</script><img src=x onerror=alert(2)> &amp; "aspas"';

test.describe('QA #83: aviso de mudança', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('qa-dono');
  const outroEmail = email('qa-outro');
  const clienteCasamento = email('qa-cli-casamento');
  const clienteAniversario = email('qa-cli-aniversario');
  const nomeCasamento = unico('Marina QA');
  const nomeAniversario = unico('Paulo QA');
  let dono: Api;
  let outro: Api;
  let casamento = '';
  let aniversario = '';
  let semEmail = '';
  const urlsVistas: string[] = [];

  async function clienteNoEvento(eventoId: string, nome: string, mail: string) {
    const cliente = await dono.ok<{ id: string }>('POST', '/api/v1/clientes', {
      nome,
      papel: 'Noiva',
      email: mail,
      ddi: '55',
      celular: '11988887777',
    });
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/clientes`, { clienteId: cliente.id });
  }

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    outro = await Api.novoDono(outroEmail);
    await dono.ok('PUT', '/api/v1/perfil', { nomeEmpresa: 'Casa QA' });
    await outro.ok('PUT', '/api/v1/perfil', { nomeEmpresa: 'Outra Casa' });

    casamento = (
      await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
        tipo: 'Casamento',
        primeiroNome: 'Marina',
        segundoNome: 'Rafael',
        data: '2030-06-20',
        hora: '16:00:00',
        cerimonia: { nome: 'Igreja Matriz' },
        recepcao: { nome: 'Espaço Jardim' },
      })
    ).id;
    await clienteNoEvento(casamento, nomeCasamento, clienteCasamento);

    aniversario = (
      await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
        tipo: 'Aniversario',
        primeiroNome: 'Paulo',
        data: '2030-08-10',
        hora: '19:00:00',
        recepcao: { nome: 'Salão Azul' },
      })
    ).id;
    await clienteNoEvento(aniversario, nomeAniversario, clienteAniversario);

    // Cliente sem e-mail no evento.
    semEmail = (
      await dono.ok<{ id: string }>('POST', '/api/v1/eventos', {
        tipo: 'Aniversario',
        primeiroNome: 'Sem Email',
        data: '2030-09-10',
        hora: '10:00:00',
        recepcao: { nome: 'Salão Verde' },
      })
    ).id;
    const semMail = await dono.chamar('POST', '/api/v1/clientes', { nome: unico('Cliente Sem Email'), papel: 'Noiva', email: '', ddi: '55', celular: '11988887777' });
    if (semMail.status < 300) {
      await dono.ok('POST', `/api/v1/eventos/${semEmail}/clientes`, { clienteId: semMail.corpo.id });
    } else {
      console.log(`QA: cliente sem e-mail recusado pela API (${semMail.status}): ${JSON.stringify(semMail.corpo)}; evento ficou sem cliente nenhum.`);
    }
  });

  async function abrirEdicao(page: Page, id: string) {
    await page.goto(`/eventos/${id}`);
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

  async function nomeDoLocal(modal: ReturnType<Page['locator']>, aba: string | RegExp, valor: string) {
    await modal.getByRole('tab', { name: aba }).click();
    await modal.locator('mat-tab-body.mat-mdc-tab-body-active app-local-campos input[formcontrolname="nome"]').fill(valor);
  }

  const aviso = (page: Page) => page.locator('mat-dialog-container').filter({ hasText: 'Avisar' }).filter({ hasText: 'sobre a mudança?' });

  function vigiarUrls(page: Page) {
    page.on('request', (r) => urlsVistas.push(r.url()));
  }

  // ---------- Caso 1: fluxo feliz ----------
  test('1a. casamento (2 locais): data + horário + cerimônia + recepção, "Salvar e avisar"', async ({ page }) => {
    const erros = vigiarErros(page);
    vigiarUrls(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, casamento);
    await digitar(modal, 'app-campo-data[rotulo="Data"] input', '04072030');
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '1830');
    await nomeDoLocal(modal, 'Cerimônia', 'Capela Nova');
    await nomeDoLocal(modal, 'Recepção', 'Salão Dourado');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();

    // pode aparecer antes a pergunta de mover prazos (só se houver tarefas); não há aqui.
    const dialogo = aviso(page);
    await expect(dialogo).toContainText('Avisar o casal sobre a mudança?');
    await expect(dialogo).toContainText(`${nomeCasamento} (${clienteCasamento})`);
    await expect(dialogo).toContainText('Data: 04/07/2030 (antes: 20/06/2030).');
    await expect(dialogo).toContainText('Horário: 18:30 (antes: 16:00).');
    await expect(dialogo).toContainText('Cerimônia: Capela Nova (antes: Igreja Matriz).');
    await expect(dialogo).toContainText('Recepção: Salão Dourado (antes: Espaço Jardim).');
    expect(await mailpit.contar(clienteCasamento, assunto), 'nada sai antes de confirmar').toBe(0);
    await dialogo.getByRole('button', { name: 'Salvar e avisar' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('aviso enviado');

    const evento = await dono.ok('GET', `/api/v1/eventos/${casamento}`);
    expect(evento.data).toBe('2030-07-04');
    expect(evento.hora).toBe('18:30:00');
    const mensagem = await mailpit.esperar(clienteCasamento, assunto);
    for (const linha of [
      'Data: 04/07/2030 (antes: 20/06/2030).',
      'Horário: 18:30 (antes: 16:00).',
      'Cerimônia: Capela Nova (antes: Igreja Matriz).',
      'Recepção: Salão Dourado (antes: Espaço Jardim).',
    ]) {
      expect(mensagem.Text).toContain(linha);
    }
    expect(mensagem.Text).toContain('Casa QA atualizou os dados do evento');
    expect(await mailpit.contar(clienteCasamento, assunto)).toBe(1);
    await erros.conferir();
  });

  test('1b. aniversário (1 local): data + horário + local, "Salvar e avisar"', async ({ page }) => {
    const erros = vigiarErros(page);
    vigiarUrls(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, aniversario);
    await digitar(modal, 'app-campo-data[rotulo="Data"] input', '15082030');
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '2000');
    console.log(`QA: abas do aniversário = ${await modal.getByRole('tab').allInnerTexts()}`);
    await nomeDoLocal(modal, /Local|Recepção/, 'Salão Rosa');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();

    const dialogo = aviso(page);
    await expect(dialogo).toContainText(/Avisar (o cliente|os clientes) sobre a mudança\?/);
    await expect(dialogo).toContainText('Data: 15/08/2030 (antes: 10/08/2030).');
    await expect(dialogo).toContainText('Horário: 20:00 (antes: 19:00).');
    await expect(dialogo).toContainText('Local: Salão Rosa (antes: Salão Azul).');
    await dialogo.getByRole('button', { name: 'Salvar e avisar' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('aviso enviado');
    const mensagem = await mailpit.esperar(clienteAniversario, assunto);
    expect(mensagem.Text).toContain('Local: Salão Rosa (antes: Salão Azul).');
    expect(await mailpit.contar(clienteAniversario, assunto)).toBe(1);
    await erros.conferir();
  });

  // ---------- Caso 2 ----------
  test('2. mudar só um campo que não é data/horário/local (tags) salva sem perguntar', async ({ page }) => {
    const erros = vigiarErros(page);
    vigiarUrls(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const antes = await mailpit.contar(clienteAniversario, assunto);
    const modal = await abrirEdicao(page, aniversario);
    await modal.getByLabel('Tags').fill('Assessoria completa');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');
    await expect(aviso(page)).toHaveCount(0);
    expect((await dono.ok('GET', `/api/v1/eventos/${aniversario}`)).tags).toContain('Assessoria completa');
    expect(await mailpit.contar(clienteAniversario, assunto)).toBe(antes);
    await erros.conferir();
  });

  // ---------- Caso 3 ----------
  test('3. evento sem cliente com e-mail: mudar o horário salva sem perguntar', async ({ page }) => {
    const erros = vigiarErros(page);
    vigiarUrls(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, semEmail);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '1100');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');
    await expect(aviso(page)).toHaveCount(0);
    expect((await dono.ok('GET', `/api/v1/eventos/${semEmail}`)).hora).toBe('11:00:00');
    const r = await dono.post(`/api/v1/eventos/${semEmail}/aviso-mudanca`, { mudancas: [{ campo: 'Horário', antes: '10:00', depois: '11:00' }], recado: null });
    expect(r.status, 'enviar para evento sem e-mail deve recusar').toBe(400);
    await erros.conferir();
  });

  // ---------- Caso 4 ----------
  test('4. Voltar não salva nem envia; "Salvar sem avisar" salva sem e-mail; prévia não grava', async ({ page }) => {
    const erros = vigiarErros(page);
    vigiarUrls(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const enviadosAntes = await mailpit.contar(clienteAniversario, assunto);

    // prévia pela API: não grava nem envia
    const previa = await dono.post(`/api/v1/eventos/${aniversario}/aviso-mudanca/previa`, {
      tipo: 'Aniversario',
      primeiroNome: 'Paulo',
      data: '2030-12-01',
      hora: '21:00:00',
      recepcao: { nome: 'Salão Rosa' },
    });
    expect(previa.status).toBe(200);
    expect(previa.corpo.mudancas.map((m: any) => m.campo)).toEqual(['Data', 'Horário']);
    expect((await dono.ok('GET', `/api/v1/eventos/${aniversario}`)).data).toBe('2030-08-15');

    let modal = await abrirEdicao(page, aniversario);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '2100');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await aviso(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(aviso(page)).toHaveCount(0);
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Cancelar' }).click();
    expect((await dono.ok('GET', `/api/v1/eventos/${aniversario}`)).hora).toBe('20:00:00');

    modal = await abrirEdicao(page, aniversario);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '2100');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await aviso(page).getByRole('button', { name: 'Salvar sem avisar' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Evento atualizado.');
    await expect(page.locator('.aralu-toast')).not.toContainText('aviso enviado');
    expect((await dono.ok('GET', `/api/v1/eventos/${aniversario}`)).hora).toBe('21:00:00');
    await page.waitForTimeout(1500);
    expect(await mailpit.contar(clienteAniversario, assunto), 'nenhum e-mail novo').toBe(enviadosAntes);
    await erros.conferir();
  });

  test('4b. fechar o aviso (X / Esc) também não salva', async ({ page }) => {
    vigiarUrls(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, aniversario);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '2200');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    await expect(aviso(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    expect((await dono.ok('GET', `/api/v1/eventos/${aniversario}`)).hora).toBe('21:00:00');
  });

  // ---------- Caso 5 ----------
  test('5a. recado > 1000 caracteres é recusado pela API e limitado na tela', async ({ page }) => {
    vigiarUrls(page);
    const base = [{ campo: 'Data', antes: '01/01/2030', depois: '02/01/2030' }];
    const enviadosAntes = await mailpit.contar(clienteAniversario, assunto);
    const longo = await dono.post(`/api/v1/eventos/${aniversario}/aviso-mudanca`, { mudancas: base, recado: 'a'.repeat(1001) });
    expect(longo.status).toBe(400);
    const limite = await dono.post(`/api/v1/eventos/${aniversario}/aviso-mudanca`, { mudancas: base, recado: 'b'.repeat(1000) });
    expect(limite.status, 'exatamente 1000 é aceito').toBe(200);
    expect(await mailpit.contar(clienteAniversario, assunto)).toBe(enviadosAntes + 1);
    for (const ruim of [
      { mudancas: [], recado: null },
      { mudancas: null, recado: null },
      { mudancas: Array.from({ length: 7 }, () => base[0]), recado: null },
      { mudancas: [{ campo: 'x'.repeat(301), antes: 'a', depois: 'b' }], recado: null },
      { mudancas: [{ campo: '', antes: 'a', depois: 'b' }], recado: null },
    ]) {
      const r = await dono.post(`/api/v1/eventos/${aniversario}/aviso-mudanca`, ruim);
      expect(r.status, JSON.stringify(ruim).slice(0, 80)).toBe(400);
    }
    expect(await mailpit.contar(clienteAniversario, assunto), 'pedidos inválidos não enviam').toBe(enviadosAntes + 1);

    // tela: textarea com maxlength 1000
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, aniversario);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '2300');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    const caixa = aviso(page).getByLabel('Recado (opcional)');
    await caixa.fill('c'.repeat(1500));
    expect((await caixa.inputValue()).length).toBeLessThanOrEqual(1000);
    await aviso(page).getByRole('button', { name: 'Voltar' }).click();
  });

  test('5b. recado e campos com HTML/script não viram HTML no e-mail nem executam na tela', async ({ page }) => {
    vigiarUrls(page);
    const dialogosJs: string[] = [];
    page.on('dialog', async (d) => {
      dialogosJs.push(d.message());
      await d.dismiss();
    });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const modal = await abrirEdicao(page, aniversario);
    await digitar(modal, 'app-campo-hora[rotulo="Horário do convite"] input', '2300');
    await modal.getByRole('button', { name: 'Salvar evento' }).click();
    const dialogo = aviso(page);
    await dialogo.getByLabel('Recado (opcional)').fill(SCRIPT);
    await expect(dialogo.locator('p.recado')).toContainText('<script>alert(1)</script>');
    expect(await dialogo.locator('script, img[src="x"]').count(), 'nada de tag real no diálogo').toBe(0);
    await dialogo.getByRole('button', { name: 'Salvar e avisar' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('aviso enviado');
    expect(dialogosJs, 'nenhum alert() executado').toEqual([]);

    const mensagem = await mailpit.esperar(clienteAniversario, assunto);
    // pega o e-mail mais recente (o que acabou de sair)
    const lista = (await mailpit.listar(clienteAniversario)).filter((m) => assunto.test(m.Subject));
    const recente = await mailpit.ler(lista[0].ID);
    expect(recente.HTML).not.toContain('<script>');
    expect(recente.HTML).not.toContain('<img src=x');
    expect(recente.HTML).toContain('&lt;script&gt;');
    expect(recente.Text).toContain('<script>alert(1)</script>');
    void mensagem;

    // mudanças com HTML vindas direto na API (campo, antes, depois)
    const r = await dono.post(`/api/v1/eventos/${aniversario}/aviso-mudanca`, {
      mudancas: [{ campo: '<b>Data</b>', antes: '<i>x</i>', depois: '<script>alert(3)</script>' }],
      recado: null,
    });
    expect(r.status).toBe(200);
    const lista2 = (await mailpit.listar(clienteAniversario)).filter((m) => assunto.test(m.Subject));
    const m2 = await mailpit.ler(lista2[0].ID);
    expect(m2.HTML).not.toContain('<script>alert(3)');
    expect(m2.HTML).not.toContain('<b>Data</b>');
  });

  // ---------- Caso 6 ----------
  test('6a. outra conta e sem login: as duas rotas recusam sem vazar dados', async () => {
    const enviadosAntes = await mailpit.contar(clienteCasamento, assunto);
    const corpoPrevia = { tipo: 'Casamento', primeiroNome: 'X', data: '2031-01-01', hora: '10:00:00', cerimonia: { nome: 'Teste' }, recepcao: { nome: 'Teste' } };
    const corpoEnvio = { mudancas: [{ campo: 'Data', antes: 'a', depois: 'b' }], recado: 'ataque' };

    const p = await outro.post(`/api/v1/eventos/${casamento}/aviso-mudanca/previa`, corpoPrevia);
    const e = await outro.post(`/api/v1/eventos/${casamento}/aviso-mudanca`, corpoEnvio);
    const inexistente = await outro.post(`/api/v1/eventos/00000000-0000-0000-0000-000000000001/aviso-mudanca/previa`, corpoPrevia);
    console.log(`QA 6a: outra conta prévia=${p.status} ${JSON.stringify(p.corpo)} | envio=${e.status} ${JSON.stringify(e.corpo)} | id inexistente=${inexistente.status}`);
    expect([403, 404]).toContain(p.status);
    expect([403, 404]).toContain(e.status);
    expect(p.status, 'mesmo código que evento inexistente (sem enumerar ids)').toBe(inexistente.status);
    for (const corpo of [JSON.stringify(p.corpo), JSON.stringify(e.corpo)]) {
      expect(corpo).not.toContain(clienteCasamento);
      expect(corpo).not.toContain(nomeCasamento);
      expect(corpo).not.toContain('Igreja Matriz');
      expect(corpo).not.toContain('Casa QA');
    }

    const anonimo = new Api();
    expect((await anonimo.post(`/api/v1/eventos/${casamento}/aviso-mudanca/previa`, corpoPrevia)).status).toBe(401);
    expect((await anonimo.post(`/api/v1/eventos/${casamento}/aviso-mudanca`, corpoEnvio)).status).toBe(401);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await mailpit.contar(clienteCasamento, assunto), 'nada saiu').toBe(enviadosAntes);
  });

  test('6b. Assistant: sem permissão em Eventos, fora do alcance, atribuído e com acesso total', async () => {
    const corpoPrevia = { tipo: 'Aniversario', primeiroNome: 'Paulo', data: '2031-02-02', hora: '21:00:00', recepcao: { nome: 'Salão Rosa' } };
    const corpoEnvio = { mudancas: [{ campo: 'Data', antes: 'a', depois: 'b' }], recado: 'assistente' };
    const rotas = (a: Api, id: string) =>
      Promise.all([a.post(`/api/v1/eventos/${id}/aviso-mudanca/previa`, corpoPrevia), a.post(`/api/v1/eventos/${id}/aviso-mudanca`, corpoEnvio)]);

    const soVer = await criarGrupo(dono, 'SoVer', { Eventos: 'Ver' });
    const restrito = await criarGrupo(dono, 'Restrito', { Eventos: 'Editar' }, false);
    const todos = await criarGrupo(dono, 'Todos', { Eventos: 'Editar' }, true);
    const a1 = await convidarAssistente(dono, soVer.id, 'qa-so-ver');
    const a2 = await convidarAssistente(dono, restrito.id, 'qa-restrita');
    const a3 = await convidarAssistente(dono, todos.id, 'qa-todos');

    const enviadosAntes = await mailpit.contar(clienteCasamento, assunto);
    const [p1, e1] = await rotas(a1.api, casamento);
    console.log(`QA 6b: assistente só-ver prévia=${p1.status} envio=${e1.status}`);
    expect([403, 404]).toContain(p1.status);
    expect([403, 404]).toContain(e1.status);

    const [p2, e2] = await rotas(a2.api, casamento);
    console.log(`QA 6b: assistente restrita (não atribuída) prévia=${p2.status} envio=${e2.status}`);
    expect(p2.status).toBe(404);
    expect(e2.status).toBe(404);
    for (const corpo of [JSON.stringify(p2.corpo), JSON.stringify(e2.corpo), JSON.stringify(p1.corpo), JSON.stringify(e1.corpo)]) {
      expect(corpo).not.toContain(clienteCasamento);
      expect(corpo).not.toContain(nomeCasamento);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(await mailpit.contar(clienteCasamento, assunto), 'nada saiu para quem não pode').toBe(enviadosAntes);

    await dono.ok('PUT', `/api/v1/eventos/${aniversario}/assistentes`, { assistentes: [a2.membroId] });
    const [p2b, e2b] = await rotas(a2.api, aniversario);
    console.log(`QA 6b: assistente restrita atribuída prévia=${p2b.status} envio=${e2b.status}`);
    expect(p2b.status).toBe(200);
    expect(e2b.status).toBe(200);

    const [p3, e3] = await rotas(a3.api, aniversario);
    console.log(`QA 6b: assistente com acesso a todos os eventos prévia=${p3.status} envio=${e3.status}`);
    expect(p3.status).toBe(200);
    expect(e3.status).toBe(200);

    // e a conta de outro dono continua sem alcançar o evento mesmo com assistente da primeira
    const [p4, e4] = await rotas(outro, aniversario);
    expect([403, 404]).toContain(p4.status);
    expect([403, 404]).toContain(e4.status);
  });

  // ---------- Caso 7 ----------
  test('7. nenhum nome ou e-mail de cliente aparece em URL (navegador e API)', async () => {
    expect(urlsVistas.length).toBeGreaterThan(10);
    const proibidos = [clienteCasamento, clienteAniversario, nomeCasamento, nomeAniversario].flatMap((v) => [v, encodeURIComponent(v), v.replaceAll(' ', '+')]);
    const vazou = urlsVistas.filter((u) => proibidos.some((p) => decodeURIComponent(u).includes(p) || u.includes(p)));
    expect(vazou, 'URLs com dado de cliente').toEqual([]);
    console.log(`QA 7: ${urlsVistas.length} URLs conferidas; rotas do aviso vistas: ${[...new Set(urlsVistas.filter((u) => u.includes('aviso-mudanca')).map((u) => u.replace(/[0-9a-f-]{36}/, '{id}')))].join(', ')}`);
  });
});
