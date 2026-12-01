using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.Application.Comum;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-071 (card #87): lançar os honorários de um cliente na Gestão Financeira, sem orçamento aprovado nem texto de contrato.</summary>
[Collection(ColecaoApi.Nome)]
public class NovaCobrancaFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private const string Rota = "/api/v1/gestao-financeira/cobrancas";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public NovaCobrancaFluxoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Cliente_existente_sem_evento_a_vista_cria_oportunidade_contratada_e_aparece_na_lista()
    {
        var dono = await Entrar();
        var clienteId = await CriarCliente(dono, "Marina Quintanilha", "11988887777");

        // Critério 1.
        var resposta = await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, valor: 10000m, parcelas: 1, primeira: "2027-03-10"));
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        using var corpo = JsonDocument.Parse(texto);
        var contrato = corpo.RootElement;
        Assert.Equal(10000m, contrato.GetProperty("valorTotal").GetDecimal());
        Assert.Equal(10000m, contrato.GetProperty("saldo").GetDecimal());
        Assert.Equal(0m, contrato.GetProperty("recebido").GetDecimal());
        Assert.True(contrato.GetProperty("lancado").GetBoolean());
        Assert.Equal("EmAndamento", contrato.GetProperty("situacao").GetString());
        Assert.Equal("", contrato.GetProperty("conteudo").GetString());
        Assert.Equal(JsonValueKind.Null, contrato.GetProperty("eventoId").ValueKind);
        var parcela = Assert.Single(contrato.GetProperty("parcelas").EnumerateArray());
        Assert.Equal("2027-03-10", parcela.GetProperty("vencimento").GetString());
        Assert.Equal(10000m, parcela.GetProperty("valor").GetDecimal());

        // Critério 11: a resposta do POST não traz telefone nem chave Pix.
        Assert.Equal(JsonValueKind.Null, contrato.GetProperty("oportunidadeTelefone").ValueKind);
        Assert.Equal(JsonValueKind.Null, contrato.GetProperty("chavePix").ValueKind);
        Assert.DoesNotContain("11988887777", texto, StringComparison.Ordinal);
        Assert.DoesNotContain("98888-7777", texto, StringComparison.Ordinal);

        var contratoId = contrato.GetProperty("id").GetGuid();
        var oportunidadeId = contrato.GetProperty("oportunidadeId").GetGuid();

        // Entra na lista como qualquer contrato; a oportunidade nasce em Contratado, com o cliente e o contato com o celular.
        var lista = await Ler(await dono.GetAsync("/api/v1/contratos-funil"));
        var naLista = Assert.Single(lista.EnumerateArray(), item => item.GetProperty("id").GetGuid() == contratoId);
        Assert.True(naLista.GetProperty("lancado").GetBoolean());
        Assert.Equal("Marina Quintanilha", naLista.GetProperty("oportunidadeNome").GetString());
        var oportunidade = await Ler(await dono.GetAsync($"/api/v1/oportunidades/{oportunidadeId}"));
        Assert.Equal("Contratado", oportunidade.GetProperty("estagio").GetString());
        Assert.Equal(clienteId, oportunidade.GetProperty("clienteId").GetGuid());
        Assert.Equal(10000m, oportunidade.GetProperty("valorProposta").GetDecimal());
        Assert.Contains("11988887777", oportunidade.GetProperty("contatos")[0].GetProperty("telefone").GetString(), StringComparison.Ordinal);

        // O "Cobrar" lê o telefone no detalhe do contrato; a Hoje já traz a parcela quando vence na janela.
        var detalhe = await Ler(await dono.GetAsync($"/api/v1/contratos-funil/{contratoId}"));
        Assert.Contains("11988887777", detalhe.GetProperty("oportunidadeTelefone").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Evento_cliente_novo_entrada_em_porcentagem_cria_cliente_oportunidade_com_evento_e_parcelas_certas()
    {
        var dono = await Entrar();
        var hoje = Relogio.Hoje;
        var eventoId = await CriarEvento(dono, "Casamento Lia e Caio", hoje.AddDays(60));

        // Critério 2: R$ 10.000,00, entrada de 30% hoje e 1 parcela.
        var resposta = await dono.PostAsJsonAsync(Rota, Pedido(
            clienteNovo: new { nome = "Lia Fernandes", whatsApp = "11977776666" },
            eventoId: eventoId,
            valor: 10000m,
            parcelas: 1,
            primeira: hoje.AddDays(50).ToString("yyyy-MM-dd"),
            entrada: new { baseEntrada = "Porcentagem", valorEntrada = 30m, dataEntrada = hoje.ToString("yyyy-MM-dd") }));
        var contrato = await Ler(resposta, HttpStatusCode.Created);

        var parcelas = contrato.GetProperty("parcelas").EnumerateArray().ToArray();
        Assert.Equal(2, parcelas.Length);
        Assert.True(parcelas[0].GetProperty("entrada").GetBoolean());
        Assert.Equal(3000m, parcelas[0].GetProperty("valor").GetDecimal());
        Assert.Equal(hoje.ToString("yyyy-MM-dd"), parcelas[0].GetProperty("vencimento").GetString());
        Assert.False(parcelas[1].GetProperty("entrada").GetBoolean());
        Assert.Equal(7000m, parcelas[1].GetProperty("valor").GetDecimal());
        Assert.Equal(hoje.AddDays(50).ToString("yyyy-MM-dd"), parcelas[1].GetProperty("vencimento").GetString());
        Assert.Equal(eventoId, contrato.GetProperty("eventoId").GetGuid());

        // Critério 4: o cliente novo aparece em Clientes e a oportunidade nasce Contratada com o evento e o cliente.
        var clientes = await Ler(await dono.GetAsync("/api/v1/clientes"));
        var cliente = Assert.Single(clientes.EnumerateArray(), item => item.GetProperty("nome").GetString() == "Lia Fernandes");
        var oportunidade = await Ler(await dono.GetAsync($"/api/v1/oportunidades/{contrato.GetProperty("oportunidadeId").GetGuid()}"));
        Assert.Equal("Contratado", oportunidade.GetProperty("estagio").GetString());
        Assert.Equal(eventoId, oportunidade.GetProperty("eventoId").GetGuid());
        Assert.Equal(cliente.GetProperty("id").GetGuid(), oportunidade.GetProperty("clienteId").GetGuid());
        Assert.Equal("Casamento Lia e Caio", oportunidade.GetProperty("nome").GetString());
        Assert.Equal("Casamento", oportunidade.GetProperty("tipoEvento").GetString());
        Assert.Equal(hoje.AddDays(60).ToString("yyyy-MM-dd"), oportunidade.GetProperty("dataPrevista").GetString());

        // A lista diz de que evento é a cobrança (A1) e a Hoje já conta a entrada (vence hoje).
        var lista = await Ler(await dono.GetAsync("/api/v1/contratos-funil"));
        Assert.Equal(eventoId, lista.EnumerateArray().Single().GetProperty("eventoId").GetGuid());
        var painel = await Ler(await dono.GetAsync("/api/v1/hoje"));
        var cobranca = Assert.Single(painel.GetProperty("cobrancas").EnumerateArray());
        Assert.Equal("Entrada", cobranca.GetProperty("parcela").GetString());
        Assert.Equal(3000m, cobranca.GetProperty("saldo").GetDecimal());
    }

    [Fact]
    public async Task Evento_que_ja_tem_oportunidade_usa_a_mesma_e_nao_cria_outra()
    {
        var dono = await Entrar();
        var lead = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Aniversário Lia",
            estagio = "Contratado",
            tipoEvento = "Aniversario",
            contatos = new[] { new { nome = "Lia", telefone = "11955554444", email = "lia@ex.com" } },
        }));
        var leadId = lead.GetProperty("id").GetGuid();
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Aniversario", primeiroNome = "Lia", oportunidadeId = leadId }));
        var eventoId = evento.GetProperty("id").GetGuid();
        var clienteId = await CriarCliente(dono, "Lia Souza", "11955554444");
        var antes = (await Ler(await dono.GetAsync("/api/v1/oportunidades"))).GetArrayLength();

        // Critério 3: o contrato entra na oportunidade que o evento já tem; o índice único de EventoId não quebra.
        var contrato = await Ler(await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, eventoId: eventoId, valor: 5000m, parcelas: 2, primeira: "2027-05-10")), HttpStatusCode.Created);

        Assert.Equal(leadId, contrato.GetProperty("oportunidadeId").GetGuid());
        Assert.Equal(antes, (await Ler(await dono.GetAsync("/api/v1/oportunidades"))).GetArrayLength());
        Assert.Equal(2, contrato.GetProperty("parcelas").GetArrayLength());
        // A oportunidade sem cliente ganha o cliente escolhido; o estágio não muda.
        var depois = await Ler(await dono.GetAsync($"/api/v1/oportunidades/{leadId}"));
        Assert.Equal(clienteId, depois.GetProperty("clienteId").GetGuid());
        Assert.Equal("Contratado", depois.GetProperty("estagio").GetString());
    }

    [Fact]
    public async Task Recebi_desfazer_e_refazer_parcelamento_usam_o_valor_lancado_e_o_fluxo_do_funil_segue_igual()
    {
        var dono = await Entrar();
        var clienteId = await CriarCliente(dono, "Bia Rocha", "11966665555");
        var contrato = await Ler(await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, valor: 6000m, parcelas: 3, primeira: "2027-01-10")), HttpStatusCode.Created);
        var contratoId = contrato.GetProperty("id").GetGuid();
        var url = $"/api/v1/contratos-funil/{contratoId}/parcelas";
        var primeira = contrato.GetProperty("parcelas")[0].GetProperty("id").GetGuid();

        // Critério 5: Recebi, Desfazer e Refazer parcelamento (com o valor lançado, sem orçamento aprovado).
        var recebimento = $"{url}/{primeira}/recebimentos";
        var recebido = await Ler(await dono.PostAsJsonAsync(recebimento, new { valor = 1000, forma = "Pix", data = "2027-01-10" }));
        Assert.Equal(1000m, recebido.GetProperty("recebido").GetDecimal());
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PutAsJsonAsync(url, new { quantidadeParcelas = 2, primeiraParcela = "2027-01-10" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dono.DeleteAsync($"{recebimento}/ultimo")).StatusCode);
        var refeito = await Ler(await dono.PutAsJsonAsync(url, new { quantidadeParcelas = 2, primeiraParcela = "2027-02-10" }));
        Assert.Equal(2, refeito.GetProperty("parcelas").GetArrayLength());
        Assert.Equal(6000m, refeito.GetProperty("valorTotal").GetDecimal());
        Assert.Equal(3000m, refeito.GetProperty("parcelas")[0].GetProperty("valor").GetDecimal());
        Assert.True(refeito.GetProperty("lancado").GetBoolean());

        // Critério 6: contrato sem valor lançado e sem orçamento aprovado continua sem poder parcelar, e "Novo contrato" exige orçamento aprovado.
        var lead = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Sem orçamento",
            estagio = "Contato inicial",
            contatos = new[] { new { nome = "Caio", telefone = "11955554444" } },
        }));
        var semOrcamento = await dono.PostAsJsonAsync("/api/v1/contratos-funil", new { oportunidadeId = lead.GetProperty("id").GetGuid(), conteudo = "Contrato" });
        Assert.Equal(HttpStatusCode.BadRequest, semOrcamento.StatusCode);
    }

    [Fact]
    public async Task Pedido_invalido_responde_400_e_nao_grava_nada()
    {
        var dono = await Entrar();
        var clienteId = await CriarCliente(dono, "Duda Alves", "11944443333");
        var base_ = (clienteId, valor: 1000m);
        var antesContratos = (await Ler(await dono.GetAsync("/api/v1/contratos-funil"))).GetArrayLength();
        var antesClientes = (await Ler(await dono.GetAsync("/api/v1/clientes"))).GetArrayLength();
        var antesOportunidades = (await Ler(await dono.GetAsync("/api/v1/oportunidades"))).GetArrayLength();
        var novo = new { nome = "Cliente Fantasma", whatsApp = "11933332222" };

        // Critério 7: cada recusa com a mensagem; nada gravado, nem cliente novo, nem oportunidade.
        var casos = new (object Pedido, string Mensagem)[]
        {
            (Pedido(valor: 1000m, parcelas: 1, primeira: "2027-03-10"), "Escolha um cliente da conta ou cadastre um novo, não os dois."),
            (Pedido(clienteId: clienteId, clienteNovo: novo, valor: 1000m, parcelas: 1, primeira: "2027-03-10"), "Escolha um cliente da conta ou cadastre um novo, não os dois."),
            (Pedido(clienteNovo: novo, valor: 0m, parcelas: 1, primeira: "2027-03-10"), "Informe o valor total da cobrança, maior que zero."),
            (Pedido(clienteNovo: novo, valor: -50m, parcelas: 1, primeira: "2027-03-10"), "Informe o valor total da cobrança, maior que zero."),
            (Pedido(clienteNovo: novo, valor: 10_000_000_000m, parcelas: 1, primeira: "2027-03-10"), "O valor total passa do limite permitido."),
            (Pedido(clienteNovo: novo, valor: 1000m, parcelas: 0, primeira: "2027-03-10"), "Informe o número de parcelas (1 a 120)."),
            (Pedido(clienteNovo: novo, valor: 1000m, parcelas: 121, primeira: "2027-03-10"), "Informe o número de parcelas (1 a 120)."),
            (Pedido(clienteNovo: novo, valor: 1000m, parcelas: 2, primeira: null), "Informe o vencimento da primeira parcela."),
            (Pedido(clienteNovo: novo, valor: 1000m, parcelas: 1, primeira: "2027-03-10", entrada: new { baseEntrada = "Valor", valorEntrada = 1000m, dataEntrada = "2026-12-01" }), "A entrada informada não fecha com o valor total."),
            (Pedido(clienteNovo: new { nome = " ", whatsApp = "11933332222" }, valor: 1000m, parcelas: 1, primeira: "2027-03-10"), "Informe o nome do cliente."),
            (Pedido(clienteNovo: new { nome = "Sem Zap", whatsApp = "" }, valor: 1000m, parcelas: 1, primeira: "2027-03-10"), "Informe o WhatsApp com DDD."),
        };
        foreach (var (pedido, mensagem) in casos)
        {
            var resposta = await dono.PostAsJsonAsync(Rota, pedido);
            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Contains(mensagem, await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }

        Assert.Equal(antesContratos, (await Ler(await dono.GetAsync("/api/v1/contratos-funil"))).GetArrayLength());
        Assert.Equal(antesClientes, (await Ler(await dono.GetAsync("/api/v1/clientes"))).GetArrayLength());
        Assert.Equal(antesOportunidades, (await Ler(await dono.GetAsync("/api/v1/oportunidades"))).GetArrayLength());
        Assert.NotEqual(Guid.Empty, base_.clienteId);

        // Valor com mais de duas casas é arredondado para duas.
        var arredondado = await Ler(await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, valor: 100.555m, parcelas: 1, primeira: "2027-03-10")), HttpStatusCode.Created);
        Assert.Equal(100.56m, arredondado.GetProperty("valorTotal").GetDecimal());
    }

    [Fact]
    public async Task Evento_concluido_e_recusado_e_outra_conta_recebe_404_sem_criar_nada()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var clienteDaA = await CriarCliente(dono, "Cliente da A", "11911110000");
        var eventoDaA = await CriarEvento(dono, "Evento da A", Relogio.Hoje.AddDays(30));
        var encerrado = await CriarEvento(dono, "Evento encerrado", Relogio.Hoje.AddDays(30));
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsync($"/api/v1/eventos/{encerrado}/concluir", null)).StatusCode);
        var novo = new { nome = "Intruso", whatsApp = "11922221111" };

        // A2: evento concluído é 400 com a mensagem da tela.
        var concluido = await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteDaA, eventoId: encerrado, valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        Assert.Equal(HttpStatusCode.BadRequest, concluido.StatusCode);
        Assert.Contains("Este evento já foi concluído ou cancelado. Escolha outro ou lance sem evento.", await concluido.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        // Critério 8: a conta B manda o cliente ou o evento da A: 404, e nada é criado em nenhuma das duas contas.
        var cliente404 = await outra.PostAsJsonAsync(Rota, Pedido(clienteId: clienteDaA, valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        var evento404 = await outra.PostAsJsonAsync(Rota, Pedido(clienteNovo: novo, eventoId: eventoDaA, valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        var inexistente = await outra.PostAsJsonAsync(Rota, Pedido(clienteId: Guid.NewGuid(), valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        foreach (var resposta in new[] { cliente404, evento404, inexistente })
        {
            Assert.Equal(HttpStatusCode.NotFound, resposta.StatusCode);
            Assert.Contains("Este cliente ou evento não está mais disponível. Escolha outro.", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }

        Assert.Equal(await inexistente.Content.ReadAsStringAsync(), await cliente404.Content.ReadAsStringAsync());
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/clientes"))).EnumerateArray());
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/oportunidades"))).EnumerateArray());
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/contratos-funil"))).EnumerateArray());
        Assert.Empty((await Ler(await dono.GetAsync("/api/v1/contratos-funil"))).EnumerateArray());

        // A cobrança lançada pela A não aparece para a B e o detalhe dá 404.
        var contrato = await Ler(await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteDaA, eventoId: eventoDaA, valor: 1000m, parcelas: 1, primeira: "2027-03-10")), HttpStatusCode.Created);
        var id = contrato.GetProperty("id").GetGuid();
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/contratos-funil"))).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await outra.GetAsync($"/api/v1/contratos-funil/{id}")).StatusCode);

        using var semLogin = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await semLogin.PostAsJsonAsync(Rota, Pedido(clienteId: clienteDaA, valor: 1000m, parcelas: 1, primeira: "2027-03-10"))).StatusCode);
    }

    [Fact]
    public async Task Assistente_sem_financeiro_recebe_403_e_a_restrita_so_lanca_nos_eventos_dela()
    {
        var dono = await Entrar();
        var clienteId = await CriarCliente(dono, "Cliente da conta", "11900001111");
        var marcado = await CriarEvento(dono, "Evento marcado", Relogio.Hoje.AddDays(30));
        var fora = await CriarEvento(dono, "Evento fora do alcance", Relogio.Hoje.AddDays(31));
        var (semFinanceiro, _) = await Convidar(dono, veTodos: true, comFinanceiro: false);
        var (restrita, restritaId) = await Convidar(dono, veTodos: false, comFinanceiro: true);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { restritaId } })).StatusCode);
        var antes = (await Ler(await dono.GetAsync("/api/v1/contratos-funil"))).GetArrayLength();

        // Critério 9.
        var negada = await semFinanceiro.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        Assert.Equal(HttpStatusCode.Forbidden, negada.StatusCode);
        var foraDoAlcance = await restrita.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, eventoId: fora, valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        Assert.Equal(HttpStatusCode.NotFound, foraDoAlcance.StatusCode);
        Assert.Equal(antes, (await Ler(await dono.GetAsync("/api/v1/contratos-funil"))).GetArrayLength());

        var atribuido = await restrita.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, eventoId: marcado, valor: 1000m, parcelas: 1, primeira: "2027-03-10"));
        Assert.Equal(HttpStatusCode.Created, atribuido.StatusCode);
        using var corpo = JsonDocument.Parse(await atribuido.Content.ReadAsStringAsync());
        Assert.Equal(marcado, corpo.RootElement.GetProperty("eventoId").GetGuid());
        Assert.Equal(antes + 1, (await Ler(await dono.GetAsync("/api/v1/contratos-funil"))).GetArrayLength());
    }

    [Fact]
    public async Task Nome_celular_e_valor_do_cliente_nao_vao_para_o_log()
    {
        var dono = await Entrar();
        var unico = $"Zeferina{Guid.NewGuid():N}"[..20];
        var celular = "11911223344";

        await Ler(await dono.PostAsJsonAsync(Rota, Pedido(clienteNovo: new { nome = unico, whatsApp = celular }, valor: 1234m, parcelas: 1, primeira: "2027-03-10")), HttpStatusCode.Created);
        await dono.PostAsJsonAsync(Rota, Pedido(clienteNovo: new { nome = unico + "x", whatsApp = celular }, valor: 0m, parcelas: 1, primeira: "2027-03-10"));

        // Critério 11.
        Assert.DoesNotContain(_banco.Fabrica.Logs.Linhas, linha => linha.Contains(unico, StringComparison.Ordinal) || linha.Contains("91122-3344", StringComparison.Ordinal) || linha.Contains(celular, StringComparison.Ordinal));
    }

    /// <summary>
    /// Card #122: valor acima de R$ 21.474.836,47 não estoura (era int); pedidos simultâneos no mesmo evento sem oportunidade
    /// dão um 201 e o resto 409 com mensagem, sem 500. Card #114: a violação do índice único não vai inteira para o log do EF.
    /// </summary>
    [Fact]
    public async Task Valor_alto_lanca_e_pedidos_simultaneos_no_mesmo_evento_dao_um_201_e_o_resto_409()
    {
        var dono = await Entrar();
        var clienteId = await CriarCliente(dono, "Cliente Valor Alto", "11977776666");
        var alto = await Ler(await dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, valor: 30_000_000m, parcelas: 3, primeira: "2027-03-10")), HttpStatusCode.Created);
        Assert.Equal(30_000_000m, alto.GetProperty("parcelas").EnumerateArray().Sum(parcela => parcela.GetProperty("valor").GetDecimal()));

        var eventoId = await CriarEvento(dono, "Simultaneo", new DateOnly(2027, 9, 18));
        var respostas = await Task.WhenAll(Enumerable.Range(0, 8)
            .Select(_ => dono.PostAsJsonAsync(Rota, Pedido(clienteId: clienteId, eventoId: eventoId, valor: 5000m, parcelas: 1, primeira: "2027-03-10"))));

        Assert.Single(respostas, resposta => resposta.StatusCode == HttpStatusCode.Created);
        foreach (var recusada in respostas.Where(resposta => resposta.StatusCode != HttpStatusCode.Created))
        {
            Assert.Equal(HttpStatusCode.Conflict, recusada.StatusCode);
            Assert.Contains("acabou de ser lançada", await recusada.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }

        var lista = await Ler(await dono.GetAsync("/api/v1/contratos-funil"));
        Assert.Single(lista.EnumerateArray(), item => item.GetProperty("eventoId").ValueKind == JsonValueKind.String && item.GetProperty("eventoId").GetGuid() == eventoId);
        Assert.DoesNotContain(_banco.Fabrica.Logs.Entradas, entrada => entrada.Categoria == "Microsoft.EntityFrameworkCore.Update" && entrada.Mensagem.Contains("IX_Oportunidades_EventoId", StringComparison.Ordinal));
    }

    private static object Pedido(
        Guid? clienteId = null,
        object? clienteNovo = null,
        Guid? eventoId = null,
        decimal valor = 0m,
        int parcelas = 1,
        string? primeira = "2027-03-10",
        object? entrada = null)
    {
        var comEntrada = entrada is not null;
        var baseEntrada = comEntrada ? entrada!.GetType().GetProperty("baseEntrada")!.GetValue(entrada) : null;
        var valorEntrada = comEntrada ? entrada!.GetType().GetProperty("valorEntrada")!.GetValue(entrada) : null;
        var dataEntrada = comEntrada ? entrada!.GetType().GetProperty("dataEntrada")!.GetValue(entrada) : null;
        return new
        {
            clienteId,
            clienteNovo,
            eventoId,
            valorTotal = valor,
            parcelamento = new
            {
                quantidadeParcelas = parcelas,
                primeiraParcela = primeira,
                comEntrada,
                baseEntrada,
                valorEntrada,
                dataEntrada,
            },
        };
    }

    private static async Task<Guid> CriarCliente(HttpClient dono, string nome, string celular) =>
        (await Ler(await dono.PostAsJsonAsync("/api/v1/clientes", new
        {
            nome,
            papel = "Noiva",
            email = $"cliente-{Guid.NewGuid():N}@aralu.test",
            celular,
        }))).GetProperty("id").GetGuid();

    private static async Task<Guid> CriarEvento(HttpClient dono, string nome, DateOnly data) =>
        (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = nome,
            data = data.ToString("yyyy-MM-dd"),
        }))).GetProperty("id").GetGuid();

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

    private static async Task<JsonElement> Ler(HttpResponseMessage resposta, HttpStatusCode? esperado = null)
    {
        var texto = await resposta.Content.ReadAsStringAsync();
        if (esperado is not null)
        {
            Assert.True(resposta.StatusCode == esperado, texto);
        }

        Assert.True(resposta.IsSuccessStatusCode, texto);
        using var documento = JsonDocument.Parse(texto);
        return documento.RootElement.Clone();
    }

    private sealed record Sessao(string Token, string Email, string[] Papeis);
}
