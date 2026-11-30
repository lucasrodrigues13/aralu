import { test, expect, type Page } from '@playwright/test';
import { Api, ADMIN, SENHA_PADRAO, estadoAsaas, webhookAsaas } from '../../support/api';
import { convidarAssistente, criarGrupo } from '../../support/cenario';
import { cpf, email } from '../../support/dados';
import { planoPedido } from '../../support/fabricas';
import { relogio } from '../../support/relogio';
import { entrarPelaTela, vigiarErros } from '../../support/tela';
import { URLS } from '../../playwright.config';

// SPEC-070 (card #94): cancelamento com estorno no prazo de arrependimento, pela tela, com o Asaas falso do E2E.
// Nunca fala com o Asaas de verdade: o ambiente do compose.e2e.yaml aponta para o servidor simulado.

type Previa = { caso: string; valorEstorno: number; prazoEstornoAte: string | null; acessoAte: string | null; cobrancasEstorno: { origem: string; valor: number }[] };

const brl = (valor: number) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');
const semEspacoEspecial = (texto: string) => texto.replace(/\s/g, ' ');

async function assinarEPagar(dono: Api, planoId: string, forma: 'Pix' | 'Cartao' = 'Pix', pagar = true) {
  const antes = (await estadoAsaas()).assinaturas.length;
  await dono.ok('POST', '/api/v1/assinatura/assinar', { documento: cpf(), nomeCobranca: 'Assessoria E2E', formaPagamento: forma, planoId });
  const assinatura = (await estadoAsaas()).assinaturas.at(-1)!;
  expect((await estadoAsaas()).assinaturas.length).toBe(antes + 1);
  const cobranca = (await estadoAsaas()).cobrancas.filter((c) => c.subscription === assinatura.id).at(-1)!;
  if (pagar) {
    // No Asaas falso a cobrança também passa a "paga": o cancelamento não pode removê-la, e o estorno a acha.
    await fetch(`${URLS.asaas}/_cobrancas/${cobranca.id}/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'CONFIRMED' }) });
    await webhookAsaas('PAYMENT_CONFIRMED', { ...cobranca, status: 'CONFIRMED' });
  }
  return { assinatura, cobranca };
}

const estornosPedidos = async () => (await estadoAsaas()).chamadas.filter((c) => /\/refund$/.test(c.caminho));

async function falharEstorno(ativo: boolean) {
  await fetch(`${URLS.asaas}/_falhar-estorno`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ativo }) });
}

/** Id da conta do Dono, que é o do usuário no token (a rota do Admin usa esse id). */
function contaIdDe(token: string): string {
  const corpo = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as Record<string, string>;
  const guid = Object.values(corpo).find((v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
  expect(guid, 'id da conta no token').toBeTruthy();
  return guid!;
}

test.describe.serial('assinatura: cancelar com estorno no prazo de arrependimento (SPEC-070)', () => {
  let planoId: string;
  const dialogo = (page: Page) => page.locator('mat-dialog-container');

  test.beforeAll(async () => {
    await relogio.zerar();
    await falharEstorno(false);
    const admin = await Api.admin();
    planoId = (await admin.ok<{ id: string }>('POST', '/api/v1/admin/planos', planoPedido('Estorno', 149, [], 41))).id;
  });

  test.afterAll(async () => {
    await relogio.zerar();
    await falharEstorno(false);
  });

  async function abrirAssinatura(page: Page, conta: string) {
    await entrarPelaTela(page, conta, SENHA_PADRAO);
    await page.goto('/configuracoes/assinatura');
    await expect(page.getByText('Situação:')).toBeVisible();
  }

  test('no teste, sem pagar: diz que nada é cobrado e o teste segue; nenhum estorno é pedido', async ({ page }) => {
    const erros = vigiarErros(page);
    const conta = email('estorno-sem');
    const dono = await Api.novoDono(conta);
    await assinarEPagar(dono, planoId, 'Pix', false);
    const antes = (await estornosPedidos()).length;

    await abrirAssinatura(page, conta);
    await page.getByRole('button', { name: 'Cancelar assinatura' }).click();

    await expect(dialogo(page)).toContainText('Você está no teste grátis até');
    await expect(dialogo(page)).toContainText('Nada é cobrado');
    await expect(dialogo(page)).toContainText('Guardados. Os links dos clientes continuam funcionando.');
    await expect(dialogo(page).getByRole('button', { name: 'Manter assinatura' })).toBeVisible();
    await dialogo(page).getByRole('button', { name: 'Cancelar assinatura' }).click();

    await expect(page.getByText(/Assinatura cancelada\. O teste segue até/)).toBeVisible();
    await expect(dialogo(page)).toHaveCount(0);
    expect((await estornosPedidos()).length, 'sem pagamento, sem estorno').toBe(antes);
    await erros.conferir();
  });

  test('no teste, com a 1ª cobrança paga: avisa o estorno, devolve o valor e o teste segue', async ({ page }) => {
    const erros = vigiarErros(page);
    const conta = email('estorno-teste');
    const dono = await Api.novoDono(conta);
    const { cobranca } = await assinarEPagar(dono, planoId, 'Pix');
    const previa = await dono.ok<Previa>('GET', '/api/v1/assinatura/cancelamento');
    expect(previa.caso).toBe('TesteComEstorno');
    const antes = (await estornosPedidos()).length;

    await abrirAssinatura(page, conta);
    await page.getByRole('button', { name: 'Cancelar assinatura' }).click();

    await expect(dialogo(page)).toContainText('já pagou a 1ª mensalidade');
    await expect(dialogo(page)).toContainText(semEspacoEspecial(`${brl(149)} de volta no Pix`));
    await expect(dialogo(page)).toContainText('Liberado até');
    await expect(dialogo(page)).toContainText('assine de novo, sem novo teste grátis');
    const confirmar = dialogo(page).getByRole('button', { name: 'Cancelar e receber estorno' });
    await expect(confirmar).toHaveClass(/botao-perigo/);
    await confirmar.click();

    await expect(page.getByText(semEspacoEspecial(`Assinatura cancelada. Pedimos o estorno de ${brl(149)}.`))).toBeVisible();
    await expect(page.getByText(/Você cancelou a assinatura e pedimos o estorno\. O teste segue até/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Assinar', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reativar assinatura' })).toHaveCount(0);
    expect((await estornosPedidos()).length - antes, 'um único pedido de estorno').toBe(1);
    expect((await dono.ok('GET', '/api/v1/assinatura')).situacao).toBe('Trial');

    // A fatura mostra "Estornada" e a conta não pode ser cancelada de novo nem reativada.
    await expect(page.getByRole('cell', { name: 'Estornada' })).toBeVisible();
    expect((await dono.post('/api/v1/assinatura/cancelar', { caso: 'TesteComEstorno' })).status).toBe(400);
    expect((await dono.post('/api/v1/assinatura/reativar')).status).toBe(400);
    // O aviso do Asaas que chega depois não muda a conta (o teste continua).
    await webhookAsaas('PAYMENT_REFUNDED', { ...cobranca, status: 'REFUNDED' });
    expect((await dono.ok('GET', '/api/v1/assinatura')).situacao).toBe('Trial');
    await erros.conferir();
  });

  test('no prazo, depois do teste: bloqueia na hora, vai para "Assinatura cancelada" e a tela de conta bloqueada tem o suporte', async ({ page }) => {
    const erros = vigiarErros(page);
    const conta = email('estorno-prazo');
    const dono = await Api.novoDono(conta);
    await relogio.avancar({ dias: 31 });
    await relogio.rodarControleDiario();
    expect((await dono.ok('GET', '/api/v1/assinatura')).liberada, 'teste acabou').toBe(false);
    await assinarEPagar(dono, planoId, 'Pix');
    const previa = await dono.ok<Previa>('GET', '/api/v1/assinatura/cancelamento');
    expect(previa.caso).toBe('Estorno');
    const antes = (await estornosPedidos()).length;

    await abrirAssinatura(page, conta);
    await page.getByRole('button', { name: 'Cancelar assinatura' }).click();

    await expect(dialogo(page)).toContainText('Você está no prazo de arrependimento, até');
    await expect(dialogo(page)).toContainText(semEspacoEspecial(`${brl(149)} de volta no Pix`));
    await expect(dialogo(page)).toContainText('Bloqueado ao confirmar, para você e toda a equipe');
    await dialogo(page).getByRole('button', { name: 'Cancelar e receber estorno' }).click();

    await expect(page).toHaveURL(/\/conta-bloqueada/);
    await expect(page.getByText('Assinatura cancelada', { exact: true })).toBeVisible();
    await expect(page.getByText('Você cancelou a assinatura e pedimos o estorno.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Assinar de novo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'suporte@aralu.com.br' })).toBeVisible();
    expect((await estornosPedidos()).length - antes).toBe(1);
    const s = await dono.ok('GET', '/api/v1/assinatura');
    expect(s.situacao).toBe('Bloqueada');
    expect(s.canceladaComEstorno).toBe(true);
    await relogio.zerar();
    await erros.conferir();
  });

  test('o prazo acaba com o diálogo aberto: o 409 mostra a prévia nova e pede confirmação de novo', async ({ page }) => {
    const conta = email('estorno-409');
    const dono = await Api.novoDono(conta);
    await relogio.avancar({ dias: 31 });
    await relogio.rodarControleDiario();
    await assinarEPagar(dono, planoId, 'Pix');
    await abrirAssinatura(page, conta);
    await page.getByRole('button', { name: 'Cancelar assinatura' }).click();
    await expect(dialogo(page)).toContainText('Você está no prazo de arrependimento');
    const antes = (await estornosPedidos()).length;

    await relogio.avancar({ dias: 8 }); // o prazo de 7 dias passou enquanto a pessoa lia
    await dialogo(page).getByRole('button', { name: 'Cancelar e receber estorno' }).click();

    await expect(dialogo(page).getByRole('status')).toContainText('As condições do cancelamento mudaram. Confira antes de confirmar.');
    await expect(dialogo(page)).toContainText('O prazo de 7 dias para estorno terminou em');
    await expect(dialogo(page)).toContainText('A cobrança mensal para. Nada é devolvido');
    await expect(dialogo(page).getByRole('button', { name: 'Cancelar assinatura' })).toBeVisible();
    expect((await estornosPedidos()).length, 'o 409 não pede estorno').toBe(antes);

    await dialogo(page).getByRole('button', { name: 'Cancelar assinatura' }).click();
    await expect(page.getByText(/Assinatura cancelada\. A conta segue liberada até/)).toBeVisible();
    expect((await estornosPedidos()).length, 'sem estorno fora do prazo').toBe(antes);
    expect((await dono.ok('GET', '/api/v1/assinatura')).situacao).toBe('Cancelada');
    await relogio.zerar();
  });

  test('o Asaas falha no estorno: o cancelamento vale, a fatura diz "Estorno em andamento" e o Admin vê as tentativas; depois conclui', async ({ page, browser }) => {
    const conta = email('estorno-falha');
    const dono = await Api.novoDono(conta);
    await assinarEPagar(dono, planoId, 'Cartao');
    await falharEstorno(true);

    await abrirAssinatura(page, conta);
    await page.getByRole('button', { name: 'Cancelar assinatura' }).click();
    await dialogo(page).getByRole('button', { name: 'Cancelar e receber estorno' }).click();

    await expect(page.getByText(semEspacoEspecial(`Assinatura cancelada. O estorno de ${brl(149)} está em andamento. Acompanhe em Faturas.`))).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Estorno em andamento' })).toBeVisible();
    await expect(page.getByText('O prazo para o estorno chegar depende do banco ou da operadora do cartão.')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'NaoConcluido' })).toHaveCount(0);

    // O Admin vê o estorno, as tentativas e o erro do Asaas.
    const admin = await browser.newPage();
    await entrarPelaTela(admin, ADMIN.email, ADMIN.senha);
    await admin.goto(`/admin/contas/${contaIdDe(dono.token!)}`);
    await expect(admin.getByRole('heading', { name: 'Estornos' })).toBeVisible();
    await expect(admin.getByText('Tentando de novo')).toBeVisible();
    await expect(admin.getByText('1 de 10')).toBeVisible();
    await expect(admin.getByText('Saldo insuficiente para o estorno')).toBeVisible();
    await expect(admin.getByText(/R\$\s*149,00\s*estornado/)).toBeVisible();

    // O Asaas volta: o job de hora em hora tenta de novo e conclui.
    await falharEstorno(false);
    expect((await relogio.reprocessarEstornos()).reenviados).toBe(1);
    await admin.reload();
    await expect(admin.getByText('Estornada', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('cell', { name: 'Estornada' })).toBeVisible();
    await admin.close();
    await relogio.zerar();
  });

  test('depois de 10 tentativas: o Admin vê "Estorno não concluído" e o Dono segue vendo "Estorno em andamento"', async ({ page }) => {
    const conta = email('estorno-dez');
    const dono = await Api.novoDono(conta);
    await assinarEPagar(dono, planoId, 'Pix');
    await falharEstorno(true);
    await dono.ok('POST', '/api/v1/assinatura/cancelar', { caso: 'TesteComEstorno' }); // tentativa 1
    for (let i = 0; i < 9; i++) await relogio.reprocessarEstornos(); // tentativas 2 a 10
    expect((await relogio.reprocessarEstornos()).reenviados, 'depois da 10ª o job para de tentar').toBe(0);
    await falharEstorno(false);

    // O Dono nunca vê "NaoConcluido": a API devolve "Pendente" e a tela diz "Estorno em andamento".
    const faturas = await dono.ok<{ estorno: string | null }[]>('GET', '/api/v1/assinatura/faturas');
    expect(faturas.map((f) => f.estorno)).toContain('Pendente');
    expect(JSON.stringify(faturas)).not.toContain('NaoConcluido');
    await abrirAssinatura(page, conta);
    await expect(page.getByRole('cell', { name: 'Estorno em andamento' })).toBeVisible();

    const admin = await Api.admin();
    const leitura = await admin.ok<{ estornos: { situacao: string; tentativas: number }[] }>('GET', `/api/v1/admin/contas/${contaIdDe(dono.token!)}/assinatura`);
    expect(leitura.estornos[0]).toMatchObject({ situacao: 'NaoConcluido', tentativas: 10 });
    await entrarPelaTela(page, ADMIN.email, ADMIN.senha);
    await page.goto(`/admin/contas/${contaIdDe(dono.token!)}`);
    await expect(page.getByText('Estorno não concluído depois de 10 tentativas. Faça o estorno pelo painel do Asaas.')).toBeVisible();
    await expect(page.getByText('Não concluído', { exact: true })).toBeVisible();
    await expect(page.getByText('10 de 10')).toBeVisible();
  });

  test('permissões: Membro recebe 403, e cancelar na conta B não toca a conta A', async () => {
    const donoA = await Api.novoDono(email('estorno-a'));
    const donoB = await Api.novoDono(email('estorno-b'));
    const { cobranca: cobrancaA } = await assinarEPagar(donoA, planoId, 'Pix');
    await assinarEPagar(donoB, planoId, 'Pix');
    const grupo = await criarGrupo(donoA, 'Equipe', { Eventos: 'Ver' });
    const membro = await convidarAssistente(donoA, grupo.id, 'membro-estorno');

    expect((await membro.api.get('/api/v1/assinatura/cancelamento')).status).toBe(403);
    expect((await membro.api.post('/api/v1/assinatura/cancelar', { caso: 'TesteComEstorno' })).status).toBe(403);
    expect((await membro.api.get('/api/v1/assinatura')).status, 'Membro continua lendo a situação').toBe(200);

    const antes = (await estornosPedidos()).length;
    await donoB.ok('POST', '/api/v1/assinatura/cancelar', { caso: 'TesteComEstorno' });
    const pedidos = (await estornosPedidos()).slice(antes);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].caminho).not.toContain(cobrancaA.id);
    expect((await donoA.ok('GET', '/api/v1/assinatura')).assinada, 'a conta A segue assinada').toBe(true);
    expect((await donoA.ok<Previa>('GET', '/api/v1/assinatura/cancelamento')).caso, 'e ainda pode cancelar com estorno').toBe('TesteComEstorno');
  });

  test('o caso é obrigatório e tem de ser conhecido', async () => {
    const dono = await Api.novoDono(email('estorno-caso'));
    await assinarEPagar(dono, planoId, 'Pix', false);
    expect((await dono.post('/api/v1/assinatura/cancelar')).status).toBe(400);
    expect((await dono.post('/api/v1/assinatura/cancelar', { caso: 'Inventado' })).status).toBe(400);
    expect((await dono.ok('GET', '/api/v1/assinatura')).assinada).toBe(true);
  });
});
