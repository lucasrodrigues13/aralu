using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.Application.Comum;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-074 (card #84): cada cartão da Hoje conta o mesmo que a lista filtrada que ele abre.</summary>
[Collection(ColecaoApi.Nome)]
public class HojeFiltrosFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public HojeFiltrosFluxoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Numero_do_cartao_de_tarefas_e_igual_ao_tamanho_da_lista_de_cada_periodo()
    {
        var dono = await Entrar();
        var hoje = Relogio.Hoje;
        var eventoId = await CriarEvento(dono);
        var encerrado = await CriarEvento(dono);

        // Critério 1: ontem, hoje, hoje + 7, hoje + 8, marcada Atrasada com prazo futuro, sem prazo e concluída.
        await CriarTarefa(dono, eventoId, "Ontem", hoje.AddDays(-1));
        await CriarTarefa(dono, eventoId, "Hoje", hoje);
        await CriarTarefa(dono, eventoId, "Amanhã", hoje.AddDays(1));
        await CriarTarefa(dono, eventoId, "Sétimo dia", hoje.AddDays(7));
        await CriarTarefa(dono, eventoId, "Oitavo dia", hoje.AddDays(8));
        await CriarTarefa(dono, eventoId, "Marcada atrasada", hoje.AddDays(1), "Atrasada");
        await CriarTarefa(dono, eventoId, "Sem prazo", null);
        await CriarTarefa(dono, eventoId, "Concluída hoje", hoje, "Concluida");
        // Critério 3: tarefa de evento concluído com prazo hoje não conta, mas aparece em "Todas".
        await CriarTarefa(dono, encerrado, "De evento encerrado", hoje);
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsync($"/api/v1/eventos/{encerrado}/concluir", null)).StatusCode);

        var painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        Assert.Equal(hoje.AddDays(7).ToString("yyyy-MM-dd"), painel.GetProperty("ateSeteDias").GetString());
        var porPeriodo = new Dictionary<string, string[]>
        {
            ["hoje"] = ["Hoje"],
            ["atrasadas"] = ["Marcada atrasada", "Ontem"],
            ["7-dias"] = ["Amanhã", "Hoje", "Sétimo dia"],
        };
        var contagens = new Dictionary<string, int>
        {
            ["hoje"] = painel.GetProperty("tarefasHoje").GetInt32(),
            ["atrasadas"] = painel.GetProperty("tarefasAtrasadas").GetInt32(),
            ["7-dias"] = painel.GetProperty("tarefasSemana").GetInt32(),
        };
        foreach (var (periodo, esperados) in porPeriodo)
        {
            var lista = await Ler(await dono.GetAsync($"/api/v1/tarefas?periodo={periodo}"));
            Assert.Equal(esperados, lista.EnumerateArray().Select(item => item.GetProperty("titulo").GetString()!).Order().ToArray());
            Assert.Equal(contagens[periodo], lista.GetArrayLength());
            Assert.All(lista.EnumerateArray(), item => Assert.True(item.GetProperty("eventoEmAndamento").GetBoolean()));
        }

        // Cada tarefa conta ou em Atrasadas ou nos outros; "Hoje" fica dentro de "7 dias".
        Assert.Equal(1, contagens["hoje"]);
        Assert.Equal(2, contagens["atrasadas"]);
        Assert.Equal(3, contagens["7-dias"]);

        // Sem período: a lista é a de sempre, com tudo da conta (inclusive concluídas e de evento encerrado).
        var todas = await Ler(await dono.GetAsync("/api/v1/tarefas"));
        Assert.Equal(9, todas.GetArrayLength());
        Assert.Contains(todas.EnumerateArray(), item => item.GetProperty("titulo").GetString() == "De evento encerrado");

        // Critério 5: `HOJE` vale como `hoje`; valor desconhecido dá 400 e não é ignorado em silêncio.
        Assert.Equal(1, (await Ler(await dono.GetAsync("/api/v1/tarefas?periodo=HOJE"))).GetArrayLength());
        var invalido = await dono.GetAsync("/api/v1/tarefas?periodo=semana");
        Assert.Equal(HttpStatusCode.BadRequest, invalido.StatusCode);
        Assert.Contains("Período inválido. Use hoje, 7-dias ou atrasadas.", await invalido.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.GetAsync("/api/v1/tarefas?periodo=")).StatusCode);

        // Campo `atrasada` calculado no servidor, em todas as leituras.
        var porTitulo = todas.EnumerateArray().ToDictionary(item => item.GetProperty("titulo").GetString()!);
        Assert.True(porTitulo["Ontem"].GetProperty("atrasada").GetBoolean());
        Assert.True(porTitulo["Marcada atrasada"].GetProperty("atrasada").GetBoolean());
        Assert.False(porTitulo["Hoje"].GetProperty("atrasada").GetBoolean());
        Assert.False(porTitulo["Concluída hoje"].GetProperty("atrasada").GetBoolean());
        Assert.False(porTitulo["Sem prazo"].GetProperty("atrasada").GetBoolean());
        var doEvento = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"));
        Assert.Equal(2, doEvento.EnumerateArray().Count(item => item.GetProperty("atrasada").GetBoolean()));
    }

    [Fact]
    public async Task Outra_conta_e_assistente_restrita_so_veem_o_que_e_deles()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var hoje = Relogio.Hoje;
        var marcado = await CriarEvento(dono);
        var fora = await CriarEvento(dono);
        await CriarTarefa(dono, marcado, "Do marcado", hoje);
        await CriarTarefa(dono, fora, "Do outro evento", hoje);
        var (assistente, assistenteId) = await Convidar(dono, veTodos: false, comFinanceiro: true);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { assistenteId } })).StatusCode);

        // Critério 13: a conta B não recebe nada da A, e a Hoje dela não soma nada.
        foreach (var periodo in new[] { "hoje", "7-dias", "atrasadas" })
        {
            Assert.Empty((await Ler(await outra.GetAsync($"/api/v1/tarefas?periodo={periodo}"))).EnumerateArray());
        }

        var hojeDaOutra = await Ler(await outra.GetAsync("/api/v1/hoje"));
        Assert.Equal(0, hojeDaOutra.GetProperty("tarefasHoje").GetInt32());
        Assert.Equal(0, hojeDaOutra.GetProperty("tarefasSemana").GetInt32());
        Assert.Equal(0, hojeDaOutra.GetProperty("pagamentosSemana").GetInt32());

        // Critério 11: a assistente restrita só vê o evento dela, e o cartão bate com a lista.
        var lista = await Ler(await assistente.GetAsync("/api/v1/tarefas?periodo=hoje"));
        Assert.Equal(["Do marcado"], lista.EnumerateArray().Select(item => item.GetProperty("titulo").GetString()!).ToArray());
        var hojeDaAssistente = await Ler(await assistente.GetAsync("/api/v1/hoje"));
        Assert.Equal(1, hojeDaAssistente.GetProperty("tarefasHoje").GetInt32());
        Assert.Equal(2, (await Ler(await dono.GetAsync("/api/v1/hoje"))).GetProperty("tarefasHoje").GetInt32());

        using var semLogin = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await semLogin.GetAsync("/api/v1/tarefas?periodo=hoje")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await semLogin.GetAsync("/api/v1/eventos?respostas=pendentes")).StatusCode);
    }

    [Fact]
    public async Task Pagar_a_fornecedores_vai_de_hoje_ate_hoje_mais_sete_na_mesma_consulta_do_cartao()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var hoje = Relogio.Hoje;
        var eventoId = await CriarEvento(dono, "Casamento dos Pagamentos");
        var encerrado = await CriarEvento(dono, "Evento Encerrado");
        await ContratarComParcela(dono, eventoId, "Buffet", "Buffet X", hoje.AddDays(7), 2000m);
        await ContratarComParcela(dono, eventoId, "Música", "Banda Y", hoje, 1500m);
        await ContratarComParcela(dono, eventoId, "Foto", "Foto Z", hoje.AddDays(8), 900m);
        await ContratarComParcela(dono, eventoId, "Flores", "Flor W", hoje.AddDays(-1), 700m);
        var paga = await ContratarComParcela(dono, eventoId, "Doces", "Doce V", hoje.AddDays(2), 600m);
        await ContratarComParcela(dono, encerrado, "Bolo", "Bolo U", hoje.AddDays(1), 800m);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}/dinheiro/pagamentos/{paga.VinculoId}/parcelas/{paga.ParcelaId}/pago", new { pago = true })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsync($"/api/v1/eventos/{encerrado}/concluir", null)).StatusCode);

        // Critério 10: hoje + 7 entra; hoje + 8, vencida, paga e de evento encerrado, não. Ordem: vencimento, depois evento.
        var painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        var bloco = painel.GetProperty("pagamentosFornecedores");
        Assert.Equal(hoje.ToString("yyyy-MM-dd"), bloco.GetProperty("de").GetString());
        Assert.Equal(hoje.AddDays(7).ToString("yyyy-MM-dd"), bloco.GetProperty("ate").GetString());
        Assert.Equal(2, bloco.GetProperty("quantidade").GetInt32());
        Assert.Equal(3500m, bloco.GetProperty("total").GetDecimal());
        var parcelas = bloco.GetProperty("parcelas").EnumerateArray().ToArray();
        Assert.Equal(["Banda Y", "Buffet X"], parcelas.Select(item => item.GetProperty("fornecedor").GetString()!).ToArray());
        Assert.Equal(["Música", "Buffet"], parcelas.Select(item => item.GetProperty("servico").GetString()!).ToArray());
        Assert.All(parcelas, item =>
        {
            Assert.Equal(eventoId, item.GetProperty("eventoId").GetGuid());
            Assert.Equal("Casamento dos Pagamentos", item.GetProperty("evento").GetString());
            Assert.Equal("Parcela 1", item.GetProperty("parcela").GetString());
        });

        // Número do cartão = linhas e soma do bloco: saem da mesma consulta.
        Assert.Equal(bloco.GetProperty("quantidade").GetInt32(), painel.GetProperty("pagamentosSemana").GetInt32());
        Assert.Equal(bloco.GetProperty("total").GetDecimal(), painel.GetProperty("valorPagamentosSemana").GetDecimal());
        Assert.Equal(parcelas.Length, bloco.GetProperty("quantidade").GetInt32());
        Assert.Equal(parcelas.Sum(item => item.GetProperty("valor").GetDecimal()), bloco.GetProperty("total").GetDecimal());

        // Critério 13: a Hoje da outra conta não soma nada da A. A rota nova do rascunho não existe (A1 do contrato).
        var daOutra = await Ler(await outra.GetAsync("/api/v1/hoje"));
        Assert.Equal(0, daOutra.GetProperty("pagamentosFornecedores").GetProperty("quantidade").GetInt32());
        Assert.Empty(daOutra.GetProperty("pagamentosFornecedores").GetProperty("parcelas").EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await dono.GetAsync("/api/v1/pagamentos-fornecedores?periodo=7-dias")).StatusCode);
    }

    [Fact]
    public async Task Assistente_sem_financeiro_nao_recebe_pagamentos_de_fornecedores_e_a_restrita_so_os_do_evento_dela()
    {
        var dono = await Entrar();
        var hoje = Relogio.Hoje;
        var marcado = await CriarEvento(dono, "Marcado");
        var fora = await CriarEvento(dono, "Fora do alcance");
        await ContratarComParcela(dono, marcado, "Buffet", "Buffet X", hoje.AddDays(1), 1000m);
        await ContratarComParcela(dono, fora, "Música", "Banda Y", hoje.AddDays(2), 2000m);
        var (semFinanceiro, semFinanceiroId) = await Convidar(dono, veTodos: true, comFinanceiro: false);
        var (restrita, restritaId) = await Convidar(dono, veTodos: false, comFinanceiro: true);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { restritaId } })).StatusCode);
        Assert.NotEqual(Guid.Empty, semFinanceiroId);

        // Critério 12 (no desenho novo): sem o financeiro, nada de pagamento, nem número nem lista.
        var semFin = await Ler(await semFinanceiro.GetAsync("/api/v1/hoje"));
        Assert.Equal(JsonValueKind.Null, semFin.GetProperty("pagamentosFornecedores").ValueKind);
        Assert.Equal(0, semFin.GetProperty("pagamentosSemana").GetInt32());
        Assert.Equal(0m, semFin.GetProperty("valorPagamentosSemana").GetDecimal());

        // Critério 11: a restrita só soma e lista o evento dela, e o número bate com a lista.
        var daRestrita = await Ler(await restrita.GetAsync("/api/v1/hoje"));
        var bloco = daRestrita.GetProperty("pagamentosFornecedores");
        Assert.Equal(1, bloco.GetProperty("quantidade").GetInt32());
        Assert.Equal(1000m, bloco.GetProperty("total").GetDecimal());
        Assert.Equal("Buffet X", bloco.GetProperty("parcelas")[0].GetProperty("fornecedor").GetString());
        Assert.Equal(1, daRestrita.GetProperty("pagamentosSemana").GetInt32());
        Assert.Equal(2, (await Ler(await dono.GetAsync("/api/v1/hoje"))).GetProperty("pagamentosFornecedores").GetProperty("quantidade").GetInt32());
    }

    [Fact]
    public async Task Pagamentos_atrasados_trazem_so_parcela_nao_paga_vencida_antes_de_hoje_e_ficam_fora_dos_sete_dias()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var hoje = Relogio.Hoje;
        var evento = await CriarEvento(dono, "Casamento Atrasado");
        var encerrado = await CriarEvento(dono, "Evento Encerrado Atrasado");
        var daOutra = await CriarEvento(outra, "Evento da Outra");
        await ContratarComParcela(dono, evento, "Buffet", "Buffet X", hoje.AddDays(-1), 1000m);
        await ContratarComParcela(dono, evento, "Música", "Banda Y", hoje.AddDays(-10), 2500m);
        await ContratarComParcela(dono, evento, "Foto", "Foto Z", hoje, 400m);
        await ContratarComParcela(dono, evento, "Flores", "Flor W", hoje.AddDays(3), 300m);
        var paga = await ContratarComParcela(dono, evento, "Doces", "Doce V", hoje.AddDays(-2), 600m);
        await ContratarComParcela(dono, encerrado, "Bolo", "Bolo U", hoje.AddDays(-3), 800m);
        await ContratarComParcela(outra, daOutra, "Som", "Som T", hoje.AddDays(-4), 9000m);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{evento}/dinheiro/pagamentos/{paga.VinculoId}/parcelas/{paga.ParcelaId}/pago", new { pago = true })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsync($"/api/v1/eventos/{encerrado}/concluir", null)).StatusCode);

        var painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        var atrasados = painel.GetProperty("pagamentosFornecedoresAtrasados");

        // Ontem e antes entram, do mais antigo para o mais novo. Hoje, futura, paga, de evento encerrado e de outra conta, não.
        Assert.Equal(2, atrasados.GetProperty("quantidade").GetInt32());
        Assert.Equal(3500m, atrasados.GetProperty("total").GetDecimal());
        var parcelas = atrasados.GetProperty("parcelas").EnumerateArray().ToArray();
        Assert.Equal(["Banda Y", "Buffet X"], parcelas.Select(item => item.GetProperty("fornecedor").GetString()!).ToArray());
        Assert.Equal([hoje.AddDays(-10).ToString("yyyy-MM-dd"), hoje.AddDays(-1).ToString("yyyy-MM-dd")], parcelas.Select(item => item.GetProperty("vencimento").GetString()!).ToArray());
        Assert.All(parcelas, item =>
        {
            Assert.Equal(evento, item.GetProperty("eventoId").GetGuid());
            Assert.Equal("Casamento Atrasado", item.GetProperty("evento").GetString());
            Assert.Equal("Parcela 1", item.GetProperty("parcela").GetString());
            Assert.True(item.TryGetProperty("servico", out _));
            Assert.True(item.TryGetProperty("valor", out _));
        });
        Assert.Equal(parcelas.Sum(item => item.GetProperty("valor").GetDecimal()), atrasados.GetProperty("total").GetDecimal());

        // O cartão e o bloco de 7 dias não mudam: só hoje e hoje + 3, sem nenhuma vencida.
        var bloco = painel.GetProperty("pagamentosFornecedores");
        Assert.Equal(2, bloco.GetProperty("quantidade").GetInt32());
        Assert.Equal(700m, bloco.GetProperty("total").GetDecimal());
        Assert.Equal(2, painel.GetProperty("pagamentosSemana").GetInt32());
        Assert.Equal(700m, painel.GetProperty("valorPagamentosSemana").GetDecimal());
        Assert.All(bloco.GetProperty("parcelas").EnumerateArray(), item =>
            Assert.True(DateOnly.Parse(item.GetProperty("vencimento").GetString()!) >= hoje));

        // Outra conta: vê só o que é dela, nada da conta A.
        var painelOutra = await Ler(await outra.GetAsync("/api/v1/hoje"));
        var atrasadosOutra = painelOutra.GetProperty("pagamentosFornecedoresAtrasados");
        Assert.Equal(1, atrasadosOutra.GetProperty("quantidade").GetInt32());
        Assert.Equal(9000m, atrasadosOutra.GetProperty("total").GetDecimal());
        Assert.Equal("Som T", atrasadosOutra.GetProperty("parcelas")[0].GetProperty("fornecedor").GetString());

        // Conta sem nenhuma parcela vencida: o bloco vem com zero, não nulo (nulo é só para quem não vê o financeiro).
        var vazia = await Ler(await (await Entrar()).GetAsync("/api/v1/hoje"));
        Assert.Equal(0, vazia.GetProperty("pagamentosFornecedoresAtrasados").GetProperty("quantidade").GetInt32());
        Assert.Equal(0m, vazia.GetProperty("pagamentosFornecedoresAtrasados").GetProperty("total").GetDecimal());
        Assert.Empty(vazia.GetProperty("pagamentosFornecedoresAtrasados").GetProperty("parcelas").EnumerateArray());
    }

    [Fact]
    public async Task Pagamentos_atrasados_usam_a_data_de_Brasilia_perto_da_meia_noite()
    {
        var dono = await Entrar();
        var hoje = Relogio.Hoje;
        var evento = await CriarEvento(dono, "Meia-noite de Brasília");
        await ContratarComParcela(dono, evento, "Buffet", "Buffet X", hoje, 1000m);
        await ContratarComParcela(dono, evento, "Música", "Banda Y", hoje.AddDays(-1), 2000m);

        // 23h30 em Brasília de `hoje` já é o dia seguinte em UTC. Pela data de Brasília, a parcela de hoje ainda não venceu.
        var relogio = new RelogioControlavel();
        relogio.Definir(new DateTimeOffset(hoje.AddDays(1).ToDateTime(new TimeOnly(2, 30)), TimeSpan.Zero));
        Assert.Equal(hoje, Project.Domain.Comum.HorarioBrasil.Data(relogio.GetUtcNow()));
        Assert.NotEqual(hoje, DateOnly.FromDateTime(relogio.GetUtcNow().UtcDateTime));
        JsonElement painel;
        try
        {
            Relogio.Usar(relogio);
            painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        }
        finally
        {
            Relogio.Usar(TimeProvider.System);
        }

        var atrasados = painel.GetProperty("pagamentosFornecedoresAtrasados");
        Assert.Equal(1, atrasados.GetProperty("quantidade").GetInt32());
        Assert.Equal("Banda Y", atrasados.GetProperty("parcelas")[0].GetProperty("fornecedor").GetString());
        Assert.Equal(hoje.ToString("yyyy-MM-dd"), painel.GetProperty("hoje").GetString());
        Assert.Equal("Buffet X", painel.GetProperty("pagamentosFornecedores").GetProperty("parcelas")[0].GetProperty("fornecedor").GetString());

        // Passada a meia-noite de Brasília, a parcela de hoje passa a atrasada e sai dos 7 dias.
        relogio.Definir(new DateTimeOffset(hoje.AddDays(1).ToDateTime(new TimeOnly(3, 30)), TimeSpan.Zero));
        try
        {
            Relogio.Usar(relogio);
            painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        }
        finally
        {
            Relogio.Usar(TimeProvider.System);
        }

        atrasados = painel.GetProperty("pagamentosFornecedoresAtrasados");
        Assert.Equal(2, atrasados.GetProperty("quantidade").GetInt32());
        Assert.Equal(["Banda Y", "Buffet X"], atrasados.GetProperty("parcelas").EnumerateArray().Select(item => item.GetProperty("fornecedor").GetString()!).ToArray());
        Assert.Equal(0, painel.GetProperty("pagamentosFornecedores").GetProperty("quantidade").GetInt32());
    }

    [Fact]
    public async Task Pagamentos_atrasados_vem_nulos_sem_financeiro_e_a_assistente_restrita_so_ve_o_evento_dela()
    {
        var dono = await Entrar();
        var hoje = Relogio.Hoje;
        var marcado = await CriarEvento(dono, "Marcado Atrasado");
        var fora = await CriarEvento(dono, "Fora do alcance Atrasado");
        await ContratarComParcela(dono, marcado, "Buffet", "Buffet X", hoje.AddDays(-2), 1000m);
        await ContratarComParcela(dono, fora, "Música", "Banda Y", hoje.AddDays(-3), 2000m);
        var (semFinanceiro, _) = await Convidar(dono, veTodos: true, comFinanceiro: false);
        var (restrita, restritaId) = await Convidar(dono, veTodos: false, comFinanceiro: true);
        var (completa, _) = await Convidar(dono, veTodos: true, comFinanceiro: true);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { restritaId } })).StatusCode);

        // Sem o financeiro: campo nulo (não lista vazia).
        var semFin = await Ler(await semFinanceiro.GetAsync("/api/v1/hoje"));
        Assert.Equal(JsonValueKind.Null, semFin.GetProperty("pagamentosFornecedoresAtrasados").ValueKind);

        // Restrita com financeiro: só o evento liberado.
        var daRestrita = (await Ler(await restrita.GetAsync("/api/v1/hoje"))).GetProperty("pagamentosFornecedoresAtrasados");
        Assert.Equal(1, daRestrita.GetProperty("quantidade").GetInt32());
        Assert.Equal(1000m, daRestrita.GetProperty("total").GetDecimal());
        Assert.Equal("Buffet X", daRestrita.GetProperty("parcelas")[0].GetProperty("fornecedor").GetString());
        Assert.Equal(marcado, daRestrita.GetProperty("parcelas")[0].GetProperty("eventoId").GetGuid());

        // Quem vê tudo, com financeiro, e o dono: os dois eventos.
        Assert.Equal(2, (await Ler(await completa.GetAsync("/api/v1/hoje"))).GetProperty("pagamentosFornecedoresAtrasados").GetProperty("quantidade").GetInt32());
        Assert.Equal(3000m, (await Ler(await dono.GetAsync("/api/v1/hoje"))).GetProperty("pagamentosFornecedoresAtrasados").GetProperty("total").GetDecimal());

        // Sem login: 401.
        Assert.Equal(HttpStatusCode.Unauthorized, (await _banco.Fabrica.CreateClient().GetAsync("/api/v1/hoje")).StatusCode);
    }

    [Fact]
    public async Task Respostas_pendentes_filtra_eventos_e_a_soma_da_coluna_e_o_numero_do_cartao()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var comPendentes = await CriarEvento(dono, "Com pendentes");
        var tudoRespondido = await CriarEvento(dono, "Tudo respondido");
        await CriarEvento(dono, "Sem convidados");
        var encerrado = await CriarEvento(dono, "Encerrado com pendentes");
        await CriarConvite(dono, comPendentes, "Família A", ["Lia", "Caio", "Bia"], responder: ["Confirmado", null, null]);
        await CriarConvite(dono, tudoRespondido, "Família B", ["Ana", "Davi"], responder: ["Confirmado", "NaoComparecera"]);
        await CriarConvite(dono, encerrado, "Família C", ["Eva"], responder: [null]);
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsync($"/api/v1/eventos/{encerrado}/concluir", null)).StatusCode);

        // Critério 9.
        var filtrada = await Ler(await dono.GetAsync("/api/v1/eventos?situacao=EmAndamento&respostas=pendentes"));
        var item = Assert.Single(filtrada.EnumerateArray());
        Assert.Equal(comPendentes, item.GetProperty("id").GetGuid());
        Assert.Equal(2, item.GetProperty("convidadosSemResposta").GetInt32());

        var emAndamento = await Ler(await dono.GetAsync("/api/v1/eventos?situacao=EmAndamento"));
        Assert.Equal(3, emAndamento.GetArrayLength());
        Assert.All(emAndamento.EnumerateArray(), evento => Assert.True(evento.TryGetProperty("convidadosSemResposta", out _)));
        var somaDaColuna = emAndamento.EnumerateArray().Sum(evento => evento.GetProperty("convidadosSemResposta").GetInt32());
        var painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        Assert.Equal(painel.GetProperty("respostasConvidados").GetProperty("pendentes").GetInt32(), somaDaColuna);
        Assert.Equal(2, somaDaColuna);

        // O filtro vale junto com os outros: sem a aba, o encerrado aparece, e o filtro tira os que não têm pendente.
        var todosOsEventos = await Ler(await dono.GetAsync("/api/v1/eventos?respostas=pendentes"));
        Assert.Equal(["Com pendentes", "Encerrado com pendentes"], todosOsEventos.EnumerateArray().Select(evento => evento.GetProperty("nome").GetString()!).Order().ToArray());
        Assert.Equal(1, (await Ler(await dono.GetAsync("/api/v1/eventos?respostas=PENDENTES&situacao=EmAndamento"))).GetArrayLength());

        // Valor desconhecido dá 400.
        var invalido = await dono.GetAsync("/api/v1/eventos?respostas=todos");
        Assert.Equal(HttpStatusCode.BadRequest, invalido.StatusCode);
        Assert.Contains("Filtro de respostas inválido. Use pendentes.", await invalido.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        // Critério 13: a outra conta não recebe evento nenhum e a Hoje dela não soma convidados da A.
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/eventos?respostas=pendentes"))).EnumerateArray());
        Assert.Equal(0, (await Ler(await outra.GetAsync("/api/v1/hoje"))).GetProperty("respostasConvidados").GetProperty("pendentes").GetInt32());
    }

    [Fact]
    public async Task Assistente_restrita_ve_so_os_eventos_dela_no_filtro_de_respostas()
    {
        var dono = await Entrar();
        var marcado = await CriarEvento(dono, "Marcado");
        var fora = await CriarEvento(dono, "Fora do alcance");
        await CriarConvite(dono, marcado, "Família A", ["Lia", "Caio"], responder: [null, null]);
        await CriarConvite(dono, fora, "Família B", ["Ana"], responder: [null]);
        var (assistente, assistenteId) = await Convidar(dono, veTodos: false, comFinanceiro: false);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { assistenteId } })).StatusCode);

        // Critério 11.
        var lista = await Ler(await assistente.GetAsync("/api/v1/eventos?respostas=pendentes"));
        var item = Assert.Single(lista.EnumerateArray());
        Assert.Equal(marcado, item.GetProperty("id").GetGuid());
        var painel = await Ler(await assistente.GetAsync("/api/v1/hoje"));
        Assert.Equal(painel.GetProperty("respostasConvidados").GetProperty("pendentes").GetInt32(), item.GetProperty("convidadosSemResposta").GetInt32());
    }

    private static async Task<Guid> CriarEvento(HttpClient dono, string nome = "Casamento") =>
        (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Formatura", primeiroNome = nome }))).GetProperty("id").GetGuid();

    private static async Task CriarTarefa(HttpClient dono, Guid eventoId, string titulo, DateOnly? prazo, string situacao = "Pendente")
    {
        var criada = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo, prazo = prazo?.ToString("yyyy-MM-dd") }));
        if (situacao != "Pendente")
        {
            var id = criada.GetProperty("id").GetGuid();
            Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/tarefas/{id}", new { titulo, prazo = prazo?.ToString("yyyy-MM-dd"), situacao })).StatusCode);
        }
    }

    private static async Task<(Guid VinculoId, Guid ParcelaId)> ContratarComParcela(HttpClient dono, Guid eventoId, string servicoNome, string fornecedorNome, DateOnly vencimento, decimal valor)
    {
        var servicoConta = await Ler(await dono.PostAsJsonAsync("/api/v1/servicos-conta", new { nome = $"{servicoNome} {Guid.NewGuid():N}"[..24] }));
        var fornecedor = await Ler(await dono.PostAsJsonAsync("/api/v1/fornecedores", new
        {
            nome = fornecedorNome,
            servicoContaIds = new[] { servicoConta.GetProperty("id").GetGuid() },
            emails = new[] { new { endereco = $"forn-{Guid.NewGuid():N}@exemplo.com" } },
            telefones = new[] { new { numero = "11999990000", movel = true } },
        }));
        var comServico = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/servicos", new { nome = servicoNome }));
        var servicoId = comServico.GetProperty("servicos").EnumerateArray()
            .Single(item => item.GetProperty("nome").GetString() == servicoNome)
            .GetProperty("id").GetGuid();
        var comFornecedor = await Ler(await dono.PostAsJsonAsync(
            $"/api/v1/eventos/{eventoId}/servicos/{servicoId}/fornecedores",
            new { fornecedorId = fornecedor.GetProperty("id").GetGuid(), etapa = "Orcamento" }));
        var vinculoId = comFornecedor.GetProperty("servicos").EnumerateArray()
            .Single(item => item.GetProperty("id").GetGuid() == servicoId)
            .GetProperty("fornecedores").EnumerateArray().Single().GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/servicos/{servicoId}/fornecedores/{vinculoId}/contratar", new { valor })).StatusCode);
        var parcelado = await Ler(await dono.PutAsJsonAsync(
            $"/api/v1/eventos/{eventoId}/dinheiro/pagamentos/{vinculoId}/parcelamento",
            new { quantidadeParcelas = 1, primeiraParcela = vencimento.ToString("yyyy-MM-dd"), comEntrada = false }));
        var parcelaId = parcelado.GetProperty("pagamentosFornecedores").EnumerateArray()
            .Single(item => item.GetProperty("pagamentoId").GetGuid() == vinculoId)
            .GetProperty("parcelas")[0].GetProperty("id").GetGuid();
        return (vinculoId, parcelaId);
    }

    /// <summary>Convite com os convidados indicados; `responder` traz a situação de cada um (nulo = continua pendente).</summary>
    private async Task CriarConvite(HttpClient dono, Guid eventoId, string nome, string[] convidados, string?[] responder)
    {
        var convite = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/convites", new
        {
            nome,
            convidados = convidados.Select((pessoa, indice) => new { nome = pessoa, ddi = indice == 0 ? "+55" : null, celular = indice == 0 ? "11911112222" : null, principal = indice == 0 }).ToArray(),
        }));
        var ids = convite.GetProperty("convidados").EnumerateArray().Select(pessoa => pessoa.GetProperty("id").GetGuid()).ToArray();
        var respostas = ids.Select((id, indice) => (id, situacao: responder[indice])).Where(item => item.situacao is not null)
            .Select(item => new { convidadoId = item.id, situacao = item.situacao }).ToArray();
        if (respostas.Length > 0)
        {
            var anonimo = _banco.Fabrica.CreateClient();
            Assert.Equal(HttpStatusCode.OK, (await anonimo.PostAsJsonAsync($"/api/v1/rsvp/{convite.GetProperty("token").GetString()}", new { respostas })).StatusCode);
        }
    }

    /// <summary>Assistente da conta; com `veTodos` falso, só vê os eventos em que está marcada.</summary>
    private async Task<(HttpClient Cliente, Guid MembroId)> Convidar(HttpClient dono, bool veTodos, bool comFinanceiro)
    {
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        var grupo = await Ler(await dono.PostAsJsonAsync("/api/v1/grupos-acesso", new
        {
            nome = $"Grupo {Guid.NewGuid():N}"[..20],
            veTodosEventos = veTodos,
            permissoes = Modulos
                .Select(modulo => new { modulo, ver = modulo != "Financeiro" || comFinanceiro, editar = modulo != "Financeiro" || comFinanceiro, excluir = modulo != "Financeiro" || comFinanceiro })
                .ToArray(),
        }));
        var convite = await Ler(await dono.PostAsJsonAsync("/api/v1/equipe", new
        {
            nome = "Ana Assistente",
            email,
            tipo = "Membro",
            grupoId = grupo.GetProperty("id").GetGuid(),
        }));
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "texto");
        var link = mensagem.Corpo[mensagem.Corpo.IndexOf("http", StringComparison.Ordinal)..].Trim();
        var query = QueryHelpers.ParseQuery(new Uri(link).Query);
        var cliente = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/aceitar-convite", new
        {
            usuarioId = query["usuarioId"].ToString(),
            token = query["token"].ToString(),
            senha = Senha,
            confirmacao = Senha,
        })).StatusCode);
        var entrada = await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha });
        Assert.Equal(HttpStatusCode.OK, entrada.StatusCode);
        var sessao = await entrada.Content.ReadFromJsonAsync<Sessao>();
        Assert.Contains("Assistant", sessao!.Papeis);
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.Token);
        return (cliente, convite.GetProperty("id").GetGuid());
    }

    private async Task<HttpClient> Entrar()
    {
        var email = $"org-{Guid.NewGuid():N}@aralu.test";
        var cliente = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true })).StatusCode);
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "confirmacao");
        var query = QueryHelpers.ParseQuery(new Uri(mensagem.Corpo).Query);
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/confirmar-email", new
        {
            usuarioId = query["usuarioId"].ToString(),
            token = query["token"].ToString(),
        })).StatusCode);
        var entrada = await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha });
        var sessao = await entrada.Content.ReadFromJsonAsync<Sessao>();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao!.Token);
        return cliente;
    }

    private static async Task<JsonElement> Ler(HttpResponseMessage resposta)
    {
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.True(resposta.IsSuccessStatusCode, texto);
        using var documento = JsonDocument.Parse(texto);
        return documento.RootElement.Clone();
    }

    private sealed record Sessao(string Token, string Email, string[] Papeis);
}
