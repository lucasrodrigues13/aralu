import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { convidarAssistente, criarGrupo } from '../../support/cenario';
import { email, unico } from '../../support/dados';
import { relogio } from '../../support/relogio';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #84 (SPEC-074): cada cartão da Hoje abre a lista já filtrada pelo que ele conta, e o número do cartão é o
 * tamanho da lista. Período: de hoje até hoje + 7, os dois dias incluídos, sem as atrasadas, com a data de Brasília.
 */
test.describe('Hoje: cartões que abrem a lista filtrada', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('dono-hoje');
  const outroEmail = email('outra-hoje');
  const nomeEvento = unico('Casamento Hoje');
  const nomeConcluido = unico('Evento Concluido Hoje');
  let dono: Api;
  let outra: Api;
  let eventoId = '';
  let concluidoId = '';

  /** Data de Brasília + n dias (`yyyy-MM-dd`). */
  const brasilia = (dias: number, base = new Date()) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(base);
    const [a, m, d] = hoje.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
  };
  const hoje = () => dono.ok<any>('GET', '/api/v1/hoje');
  /** Cria a tarefa; a situação (Atrasada, Concluida) só vale na edição, então vai num PUT em seguida. */
  const tarefa = async (api: Api, id: string, titulo: string, extra: Record<string, unknown> = {}) => {
    const { situacao, ...resto } = extra;
    const corpo = { titulo, visibilidade: 'SoEu', responsaveis: [{ papel: 'Organizer' }], checklist: [], ...resto };
    const criada = await api.ok<{ id: string }>('POST', `/api/v1/eventos/${id}/tarefas`, corpo);
    if (situacao) await api.ok('PUT', `/api/v1/tarefas/${criada.id}`, { ...corpo, situacao, atualizarServico: false });
    return criada;
  };
  const cartao = (page: Page, titulo: string) => page.locator('a').filter({ has: page.getByRole('heading', { name: titulo }) });
  const linhasDaLista = (page: Page) => page.locator('table tbody tr:not(.linha-detalhe)');

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    outra = await Api.novoDono(outroEmail);
    eventoId = (await dono.ok<{ id: string }>('POST', '/api/v1/eventos', { tipo: 'Aniversario', primeiroNome: nomeEvento, data: brasilia(60), recepcao: { nome: 'Salão' } })).id;
    concluidoId = (await dono.ok<{ id: string }>('POST', '/api/v1/eventos', { tipo: 'Aniversario', primeiroNome: nomeConcluido, data: brasilia(30), recepcao: { nome: 'Salão' } })).id;

    // Hoje (Brasília) = H. Atrasadas: H-1 e a marcada Atrasada com prazo H+1. Hoje: H. 7 dias: H e H+7. Fora: H+8, sem prazo, concluída.
    await tarefa(dono, eventoId, 'Tarefa vencida ontem', { prazo: brasilia(-1) });
    await tarefa(dono, eventoId, 'Tarefa de hoje', { prazo: brasilia(0) });
    await tarefa(dono, eventoId, 'Tarefa no sétimo dia', { prazo: brasilia(7) });
    await tarefa(dono, eventoId, 'Tarefa no oitavo dia', { prazo: brasilia(8) });
    await tarefa(dono, eventoId, 'Tarefa marcada atrasada', { prazo: brasilia(1), situacao: 'Atrasada' });
    await tarefa(dono, eventoId, 'Tarefa concluída de hoje', { prazo: brasilia(0), situacao: 'Concluida' });
    await tarefa(dono, eventoId, 'Tarefa sem prazo');
    await tarefa(dono, concluidoId, 'Tarefa de evento que vai concluir', { prazo: brasilia(0) });
    await dono.ok('POST', `/api/v1/eventos/${concluidoId}/concluir`, {});
  });

  test('os três cartões de tarefa contam como o critério 1 e cada um leva ao período certo com a lista do mesmo tamanho (critérios 1, 2 e 3)', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/hoje');

    const esperado = [
      { titulo: 'Tarefas atrasadas', periodo: 'atrasadas', numero: 2, atalho: 'Atrasadas' },
      { titulo: 'Tarefas para hoje', periodo: 'hoje', numero: 1, atalho: 'Hoje' },
      { titulo: 'Tarefas dos próximos 7 dias', periodo: '7-dias', numero: 2, atalho: 'Próximos 7 dias' },
    ];
    for (const item of esperado) {
      await page.goto('/hoje');
      await expect(cartao(page, item.titulo)).toContainText(String(item.numero));
      await cartao(page, item.titulo).click();
      await expect(page).toHaveURL(new RegExp(`/tarefas\\?periodo=${item.periodo}$`));
      await expect(page.getByRole('radio', { name: item.atalho }).or(page.getByRole('button', { name: item.atalho, pressed: true }))).toBeVisible();
      await expect(page.getByText('Só tarefas não concluídas de eventos em andamento.')).toBeVisible();
      // O número do cartão é o tamanho da lista (a tarefa do evento concluído, a concluída e a sem prazo não entram).
      await expect(linhasDaLista(page)).toHaveCount(item.numero);
    }
    await expect(page.getByText('Tarefa de evento que vai concluir')).toHaveCount(0);
    await erros.conferir();
  });

  test('"Hoje" fica dentro de "7 dias" e as atrasadas não entram em nenhum dos dois (§5.1)', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/tarefas?periodo=7-dias');
    await expect(page.getByText('Tarefa de hoje', { exact: true })).toBeVisible();
    await expect(page.getByText('Tarefa no sétimo dia')).toBeVisible();
    await expect(page.getByText('Tarefa marcada atrasada')).toHaveCount(0);
    await expect(page.getByText('Tarefa no oitavo dia')).toHaveCount(0);
    await page.goto('/tarefas?periodo=hoje');
    await expect(page.getByText('Tarefa de hoje', { exact: true })).toBeVisible();
    await expect(page.getByText('Tarefa marcada atrasada')).toHaveCount(0);
  });

  test('"Todas" traz também a tarefa do evento concluído; o endereço antigo ?filtro=atrasadas abre em Atrasadas (critérios 3 e 8)', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/tarefas');
    await expect(page.getByText('Tarefa de evento que vai concluir')).toBeVisible();
    await expect(page.getByText('Só tarefas não concluídas de eventos em andamento.')).toHaveCount(0);

    await page.goto('/tarefas?filtro=atrasadas');
    await expect(linhasDaLista(page)).toHaveCount(2);
    await expect(page.getByText('Mostrando só as tarefas atrasadas.')).toHaveCount(0);
  });

  test('trocar o atalho recarrega a lista e grava na URL; "Todas" tira o parâmetro; valor desconhecido abre em Todas', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/tarefas?periodo=semana');
    await expect(page.locator('.toast-erro')).toHaveCount(0);
    await expect(page.getByText('Tarefa de evento que vai concluir')).toBeVisible();

    await page.getByRole('radiogroup', { name: 'Período' }).getByText('Hoje', { exact: true }).click();
    await expect(page).toHaveURL(/periodo=hoje/);
    await expect(linhasDaLista(page)).toHaveCount(1);
    await page.getByRole('radiogroup', { name: 'Período' }).getByText('Todas').click();
    await expect(page).not.toHaveURL(/periodo=/);
    await erros.conferir();
  });

  test('quadro por dia: cada cartão mostra o evento e a etiqueta Atrasada só na atrasada (critério 7)', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/tarefas?periodo=atrasadas');
    await page.getByRole('radiogroup', { name: 'Visão' }).getByText('Quadro por dia').click();
    const vencida = page.locator('button.cartao').filter({ hasText: 'Tarefa vencida ontem' });
    await expect(vencida).toContainText(nomeEvento);
    await expect(vencida).toContainText('Atrasada');

    await page.goto('/tarefas?periodo=hoje');
    await page.getByRole('radiogroup', { name: 'Visão' }).getByText('Quadro por dia').click();
    const deHoje = page.locator('button.cartao').filter({ hasText: 'Tarefa de hoje' });
    await expect(deHoje).toContainText(nomeEvento);
    await expect(deHoje).not.toContainText('Atrasada');
  });

  test('a API recusa período inválido (400) e aceita maiúsculas; a conta B não recebe nada da A (critérios 5 e 13)', async () => {
    expect((await dono.get('/api/v1/tarefas?periodo=semana')).status).toBe(400);
    const maiuscula = await dono.get('/api/v1/tarefas?periodo=HOJE');
    expect(maiuscula.status).toBe(200);
    expect(maiuscula.corpo.map((t: any) => t.titulo)).toEqual(['Tarefa de hoje']);
    expect((await dono.ok<any[]>('GET', '/api/v1/tarefas?periodo=atrasadas')).every((t) => t.atrasada)).toBe(true);

    expect(await outra.ok<any[]>('GET', '/api/v1/tarefas?periodo=hoje')).toEqual([]);
    expect(await outra.ok<any[]>('GET', '/api/v1/tarefas?periodo=7-dias')).toEqual([]);
    expect(await outra.ok<any[]>('GET', '/api/v1/eventos?respostas=pendentes')).toEqual([]);
    const painel = await outra.ok<any>('GET', '/api/v1/hoje');
    expect([painel.tarefasHoje, painel.tarefasAtrasadas, painel.tarefasSemana, painel.pagamentosSemana]).toEqual([0, 0, 0, 0]);
  });

  test('respostas de convidados: o cartão abre os eventos com convidado sem resposta; a soma da coluna é o número do cartão (critério 9)', async ({ page }) => {
    const erros = vigiarErros(page);
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/convites`, {
      nome: 'Família Silva',
      convidados: [{ nome: 'Pedro Silva', principal: true, ddi: '+55', celular: '11911112222' }, { nome: 'Ana Silva' }, { nome: 'Caio Silva' }],
    });
    const numero = (await hoje()).respostasConvidados.pendentes;
    expect(numero).toBe(3);

    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/hoje');
    await cartao(page, 'Respostas de convidados').click();
    await expect(page).toHaveURL(/\/eventos\?situacao=EmAndamento&respostas=pendentes/);
    await expect(page.getByText('Mostrando 1 evento com 3 convidados sem resposta.')).toBeVisible();
    // Evento sem convidado pendente (o concluído nem é da aba) não aparece.
    const linha = page.locator('tr').filter({ hasText: nomeEvento });
    await expect(linha.getByRole('link', { name: '3 convidados sem resposta' })).toHaveText('3');
    await linha.getByRole('link', { name: '3 convidados sem resposta' }).click();
    await expect(page).toHaveURL(new RegExp(`/eventos/${eventoId}/convidados\\?situacao=Pendente`));

    const doAlerta = await dono.ok<any[]>('GET', '/api/v1/eventos?situacao=EmAndamento&respostas=pendentes');
    expect(doAlerta.reduce((soma, e) => soma + e.convidadosSemResposta, 0)).toBe(numero);
    expect((await dono.get('/api/v1/eventos?respostas=todos')).status).toBe(400);
    await erros.conferir();
  });

  test('pagar a fornecedores: o cartão rola até o bloco na própria Hoje e número, valor e linhas batem (critério 10)', async ({ page }) => {
    const erros = vigiarErros(page);
    const servicoConta = await dono.ok<{ id: string }>('POST', '/api/v1/servicos-conta', { nome: unico('Serviço Banda') });
    const fornecedor = await dono.ok<{ id: string }>('POST', '/api/v1/fornecedores', {
      nome: 'Banda Teste', servicoContaIds: [servicoConta.id], emails: [{ endereco: 'banda@exemplo.com' }], telefones: [{ numero: '11999990000', movel: true }],
    });
    const comServico = await dono.ok<any>('POST', `/api/v1/eventos/${eventoId}/servicos`, { nome: 'Banda' });
    const servicoId = comServico.servicos.find((s: any) => s.nome === 'Banda').id;
    const comFornecedor = await dono.ok<any>('POST', `/api/v1/eventos/${eventoId}/servicos/${servicoId}/fornecedores`, { fornecedorId: fornecedor.id, etapa: 'Orcamento' });
    const vinculoId = comFornecedor.servicos.find((s: any) => s.id === servicoId).fornecedores[0].id;
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/servicos/${servicoId}/fornecedores/${vinculoId}/contratar`, { valor: 4000 });
    // 2 parcelas de R$ 2.000,00: a 1ª vence em H+2 (entra), a 2ª um mês depois (fora da janela de 7 dias).
    await dono.ok('PUT', `/api/v1/eventos/${eventoId}/dinheiro/pagamentos/${vinculoId}/parcelamento`, { quantidadeParcelas: 2, primeiraParcela: brasilia(2), comEntrada: false });

    const painel = await hoje();
    expect(painel.pagamentosSemana).toBe(1);
    expect(painel.valorPagamentosSemana).toBe(2000);
    expect(painel.pagamentosFornecedores.quantidade).toBe(painel.pagamentosSemana);
    expect(painel.pagamentosFornecedores.total).toBe(painel.valorPagamentosSemana);
    expect(painel.pagamentosFornecedores.ate).toBe(painel.ateSeteDias);

    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/hoje');
    const cartaoPagar = cartao(page, 'Pagar a fornecedores');
    await expect(cartaoPagar).toContainText('2.000,00');
    await expect(cartaoPagar).not.toContainText(/semana/i);
    await cartaoPagar.click();

    const bloco = page.locator('#pagar-fornecedores');
    await expect(bloco).toBeVisible();
    await expect(bloco).toBeInViewport();
    await expect(bloco.getByRole('heading', { name: 'Pagar a fornecedores' }).or(bloco.locator('mat-card-title'))).toBeFocused();
    await expect(page).toHaveURL(/\/hoje#pagar-fornecedores$/);
    const linhas = bloco.locator('tbody tr');
    await expect(linhas).toHaveCount(2);
    await expect(linhas.nth(0)).toContainText(nomeEvento);
    await expect(linhas.nth(0)).toContainText('Banda Teste');
    await expect(linhas.nth(0)).toContainText('2.000,00');
    await expect(linhas.nth(1)).toContainText('Total · 1 parcela');
    await bloco.getByRole('link', { name: nomeEvento }).click();
    await expect(page).toHaveURL(new RegExp(`/eventos/${eventoId}/dinheiro`));
    await erros.conferir();
  });

  test('pagamentos atrasados: o bloco aparece só em Tarefas › Atrasadas, acima da lista, e a Hoje não os conta (decisão do dono)', async ({ page }) => {
    const erros = vigiarErros(page);
    const servicoConta = await dono.ok<{ id: string }>('POST', '/api/v1/servicos-conta', { nome: unico('Serviço Doces') });
    const fornecedor = await dono.ok<{ id: string }>('POST', '/api/v1/fornecedores', {
      nome: 'Casa Doce Teste', servicoContaIds: [servicoConta.id], emails: [{ endereco: 'doce@exemplo.com' }], telefones: [{ numero: '11999991111', movel: true }],
    });
    const comServico = await dono.ok<any>('POST', `/api/v1/eventos/${eventoId}/servicos`, { nome: 'Doces' });
    const servicoId = comServico.servicos.find((s: any) => s.nome === 'Doces').id;
    const comFornecedor = await dono.ok<any>('POST', `/api/v1/eventos/${eventoId}/servicos/${servicoId}/fornecedores`, { fornecedorId: fornecedor.id, etapa: 'Orcamento' });
    const vinculoId = comFornecedor.servicos.find((s: any) => s.id === servicoId).fornecedores[0].id;
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/servicos/${servicoId}/fornecedores/${vinculoId}/contratar`, { valor: 3000 });
    // 2 parcelas de R$ 1.500,00: a 1ª venceu há 3 dias (atrasada), a 2ª vence daqui a ~4 semanas (fora de tudo).
    await dono.ok('PUT', `/api/v1/eventos/${eventoId}/dinheiro/pagamentos/${vinculoId}/parcelamento`, { quantidadeParcelas: 2, primeiraParcela: brasilia(-3), comEntrada: false });

    // API: a vencida vai só para o campo novo; o cartão e o bloco de 7 dias não mudam.
    const painel = await hoje();
    expect(painel.pagamentosFornecedoresAtrasados.quantidade).toBe(1);
    expect(painel.pagamentosFornecedoresAtrasados.total).toBe(1500);
    expect(painel.pagamentosFornecedoresAtrasados.parcelas[0]).toMatchObject({ fornecedor: 'Casa Doce Teste', servico: 'Doces', vencimento: brasilia(-3), valor: 1500 });
    expect(painel.pagamentosSemana).toBe(1);
    expect(painel.pagamentosFornecedores.parcelas.map((p: any) => p.fornecedor)).not.toContain('Casa Doce Teste');

    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    // A Hoje não mostra o bloco de atrasados nem muda o de 7 dias.
    await page.goto('/hoje');
    await expect(page.locator('#pagar-fornecedores tbody tr')).toHaveCount(2);
    await expect(page.getByText('Pagamentos a fornecedores atrasados')).toHaveCount(0);

    // Em Atrasadas: o bloco aparece acima da lista, com as colunas, o link para o Financeiro e o total.
    await page.goto('/tarefas?periodo=atrasadas');
    const bloco = page.locator('#pagamentos-atrasados');
    await expect(bloco.getByRole('heading', { level: 2, name: 'Pagamentos a fornecedores atrasados' })).toBeVisible();
    await expect(bloco).toContainText('Parcelas vencidas e não pagas. Marque como pago no Financeiro do evento.');
    const linhas = bloco.locator('tbody tr');
    await expect(linhas).toHaveCount(2);
    await expect(linhas.nth(0)).toContainText(nomeEvento);
    await expect(linhas.nth(0)).toContainText('Casa Doce Teste · Doces');
    await expect(linhas.nth(0)).toContainText('1.500,00');
    await expect(linhas.nth(1)).toContainText('Total · 1 parcela');
    await expect(linhas.nth(1)).toContainText('1.500,00');
    // Acima da lista de tarefas.
    const topoBloco = (await bloco.boundingBox())!.y;
    const topoLista = (await linhasDaLista(page).first().boundingBox())!.y;
    expect(topoBloco).toBeLessThan(topoLista);
    await bloco.getByRole('link', { name: nomeEvento }).click();
    await expect(page).toHaveURL(new RegExp(`/eventos/${eventoId}/dinheiro`));

    // Nos outros períodos o bloco não aparece, e trocar o atalho o tira e o traz de volta.
    for (const periodo of ['hoje', '7-dias']) {
      await page.goto(`/tarefas?periodo=${periodo}`);
      await expect(page.getByText('Tarefas', { exact: true }).first()).toBeVisible();
      await expect(page.locator('#pagamentos-atrasados')).toHaveCount(0);
    }
    await page.goto('/tarefas');
    await expect(page.locator('#pagamentos-atrasados')).toHaveCount(0);
    await page.getByRole('radiogroup', { name: 'Período' }).getByText('Atrasadas').click();
    await expect(page.locator('#pagamentos-atrasados')).toBeVisible();
    await page.getByRole('radiogroup', { name: 'Período' }).getByText('Hoje', { exact: true }).click();
    await expect(page.locator('#pagamentos-atrasados')).toHaveCount(0);
    await erros.conferir();
  });

  test('assistente sem o financeiro: pagamentosFornecedoresAtrasados é null e o bloco não aparece em Atrasadas', async ({ page }) => {
    const grupo = await criarGrupo(dono, 'Sem financeiro atrasados', { Eventos: 'Editar', Tarefas: 'Editar' });
    const assistente = await convidarAssistente(dono, grupo.id, 'sem-financeiro-atrasados');
    const painel = await assistente.api.ok<any>('GET', '/api/v1/hoje');
    expect(painel.pagamentosFornecedoresAtrasados).toBeNull();

    await entrarPelaTela(page, assistente.email, SENHA_PADRAO);
    await page.goto('/tarefas?periodo=atrasadas');
    await expect(page.getByRole('radiogroup', { name: 'Período' })).toBeVisible();
    await expect(page.locator('#pagamentos-atrasados')).toHaveCount(0);
    await expect(page.getByText('Pagamentos a fornecedores')).toHaveCount(0);
  });

  test('assistente sem o financeiro: a API manda null e a Hoje não mostra o cartão nem o bloco (critério 12, lado da tela)', async ({ page }) => {
    const grupo = await criarGrupo(dono, 'Sem financeiro hoje', { Eventos: 'Editar', Tarefas: 'Editar', Convidados: 'Editar' });
    const assistente = await convidarAssistente(dono, grupo.id, 'sem-financeiro-hoje');
    const painel = await assistente.api.ok<any>('GET', '/api/v1/hoje');
    expect(painel.pagamentosFornecedores).toBeNull();

    await entrarPelaTela(page, assistente.email, SENHA_PADRAO);
    await page.goto('/hoje');
    await expect(page.getByRole('heading', { name: 'Tarefas para hoje' })).toBeVisible();
    await expect(page.getByText('Pagar a fornecedores')).toHaveCount(0);
    await expect(page.locator('#pagar-fornecedores')).toHaveCount(0);
  });

  test('virada do dia: às 22h30 de Brasília (01h30 UTC do dia seguinte), a tarefa de hoje segue em "Hoje" e não em "Atrasadas" (critério 4)', async () => {
    // Amanhã em Brasília, dentro do teste grátis da conta (o relógio longe demais bloquearia a conta).
    const dia = brasilia(1);
    const donaDaVirada = await Api.novoDono(email('virada'));
    const ev = await donaDaVirada.ok<{ id: string }>('POST', '/api/v1/eventos', { tipo: 'Aniversario', primeiroNome: unico('Virada'), data: '2031-06-01', recepcao: { nome: 'Salão' } });
    await tarefa(donaDaVirada, ev.id, 'Vence neste dia', { prazo: dia });
    try {
      await relogio.definir(new Date(`${dia}T22:30:00-03:00`));
      const painel = await donaDaVirada.ok<any>('GET', '/api/v1/hoje');
      expect(painel.hoje).toBe(dia);
      expect([painel.tarefasHoje, painel.tarefasAtrasadas, painel.tarefasSemana]).toEqual([1, 0, 1]);
      expect((await donaDaVirada.ok<any[]>('GET', '/api/v1/tarefas?periodo=hoje')).map((t) => t.titulo)).toEqual(['Vence neste dia']);
      expect(await donaDaVirada.ok<any[]>('GET', '/api/v1/tarefas?periodo=atrasadas')).toEqual([]);

      await relogio.definir(new Date(`${brasilia(2)}T00:30:00-03:00`));
      const depois = await donaDaVirada.ok<any>('GET', '/api/v1/hoje');
      expect([depois.tarefasHoje, depois.tarefasAtrasadas]).toEqual([0, 1]);
    } finally {
      await relogio.zerar();
    }
  });
});
