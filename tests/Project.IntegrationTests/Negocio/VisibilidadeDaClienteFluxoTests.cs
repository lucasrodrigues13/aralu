using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Project.Infrastructure.Persistencia;
using Project.Infrastructure.Persistencia.Migrations;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-075 (card #90): com Cliente entre os responsáveis (da tarefa ou de um item), a visibilidade não pode ser "Só eu".</summary>
[Collection(ColecaoApi.Nome)]
public class VisibilidadeDaClienteFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private const string Mensagem = "Com Cliente entre os responsáveis da tarefa ou de um item, a visibilidade precisa ser Cliente ou Compartilhada.";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public VisibilidadeDaClienteFluxoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Criar_com_cliente_responsavel_e_so_eu_responde_400_e_nao_grava()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        var url = $"/api/v1/eventos/{eventoId}/tarefas";

        // Critério 1: pedido com Cliente e "Só eu", e pedido sem visibilidade (o padrão é "Só eu").
        await AssertRecusa(await dono.PostAsJsonAsync(url, new { titulo = "Enviar documentos", visibilidade = "SoEu", responsaveis = new[] { new { papel = "Cliente" } } }));
        await AssertRecusa(await dono.PostAsJsonAsync(url, new { titulo = "Enviar documentos", responsaveis = new[] { new { papel = "Organizer" }, new { papel = "Cliente" } } }));
        // A cliente só faz o item se vir a tarefa: o item também conta.
        await AssertRecusa(await dono.PostAsJsonAsync(url, new { titulo = "Montar lista", visibilidade = "SoEu", checklist = new object[] { new { texto = "Padrinhos", feito = false, responsavel = new { papel = "Cliente" } } } }));
        Assert.Equal(0, (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"))).GetArrayLength());

        // Critério 2: Cliente e Compartilhada valem, e "Só eu" sem a cliente também.
        foreach (var visibilidade in new[] { "Cliente", "Compartilhada" })
        {
            var criada = await Ler(await dono.PostAsJsonAsync(url, new { titulo = $"Enviar documentos {visibilidade}", visibilidade, responsaveis = new[] { new { papel = "Cliente" } } }));
            Assert.Equal(visibilidade, criada.GetProperty("visibilidade").GetString());
        }

        var soEu = await Ler(await dono.PostAsJsonAsync(url, new { titulo = "Conferir contrato", visibilidade = "SoEu", responsaveis = new[] { new { papel = "Organizer" } } }));
        Assert.Equal("SoEu", soEu.GetProperty("visibilidade").GetString());
        Assert.Equal(3, (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"))).GetArrayLength());
    }

    [Fact]
    public async Task Editar_olha_o_estado_final_e_tirar_a_cliente_nao_volta_para_so_eu()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        var soEu = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo = "Montar lista", visibilidade = "SoEu" }));
        var tarefaId = soEu.GetProperty("id").GetGuid();
        var url = $"/api/v1/tarefas/{tarefaId}";

        // Critério 3: só pôr Cliente como responsável de um item, numa tarefa "Só eu".
        await AssertRecusa(await dono.PutAsJsonAsync(url, Edicao("Montar lista", checklist: new object[] { new { texto = "Padrinhos", feito = false, responsavel = new { papel = "Cliente" } } })));
        // Cliente nos responsáveis, com a visibilidade omitida (a atual é "Só eu").
        await AssertRecusa(await dono.PutAsJsonAsync(url, Edicao("Montar lista", responsaveis: new[] { new { papel = "Cliente" } })));
        Assert.Equal("SoEu", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas")))[0].GetProperty("visibilidade").GetString());

        // Sem cliente no estado final, nada muda: omitir os campos não dá falso erro.
        var semMudanca = await Ler(await dono.PutAsJsonAsync(url, Edicao("Montar lista agora")));
        Assert.Equal("SoEu", semMudanca.GetProperty("visibilidade").GetString());

        // Cliente com visibilidade Cliente: vale.
        var comCliente = await Ler(await dono.PutAsJsonAsync(url, Edicao("Montar lista agora", visibilidade: "Cliente", responsaveis: new[] { new { papel = "Cliente" } })));
        Assert.Equal("Cliente", comCliente.GetProperty("visibilidade").GetString());

        // Critério 4: sem `visibilidade`, tirando a cliente dos responsáveis: 200 e a visibilidade continua Cliente.
        var semCliente = await Ler(await dono.PutAsJsonAsync(url, Edicao("Montar lista agora", responsaveis: new[] { new { papel = "Organizer" } })));
        Assert.Equal("Cliente", semCliente.GetProperty("visibilidade").GetString());

        // Voltar para "Só eu" enquanto a cliente é responsável (omitida nos responsáveis, a atual vale) é recusado.
        await dono.PutAsJsonAsync(url, Edicao("Montar lista agora", responsaveis: new[] { new { papel = "Cliente" } }));
        await AssertRecusa(await dono.PutAsJsonAsync(url, Edicao("Montar lista agora", visibilidade: "SoEu")));
        Assert.Equal("Cliente", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas")))[0].GetProperty("visibilidade").GetString());
    }

    [Fact]
    public async Task Aplicar_modelo_e_adicionar_em_massa_ajustam_so_eu_para_cliente()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        var modeloId = await CriarModelo(dono, "Cliente");
        // Modelo antigo: gravado como "Só eu" com a cliente responsável, antes de a regra existir.
        await ExecutarAsync($"""UPDATE "TarefaModelo" SET "Visibilidade" = 'SoEu' WHERE "ModeloId" = '{modeloId}'""");

        // Critério 5.
        await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aplicar-modelo", new { modeloId }));
        var tarefas = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"));
        Assert.Equal("Cliente", Tarefa(tarefas, "Enviar documentos").GetProperty("visibilidade").GetString());
        Assert.Equal("Cliente", Tarefa(tarefas, "Montar lista").GetProperty("visibilidade").GetString());
        Assert.Equal("SoEu", Tarefa(tarefas, "Conferir contrato").GetProperty("visibilidade").GetString());

        var emMassa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas/em-massa", new
        {
            linhas = new object[]
            {
                new { titulo = "Comprar alianças", responsaveis = new[] { new { papel = "Cliente" } } },
                new { titulo = "Reservar o salão", responsaveis = new[] { new { papel = "Organizer" } } },
            },
        }));
        Assert.Equal(2, emMassa.GetProperty("adicionadas").GetInt32());
        var depois = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"));
        Assert.Equal("Cliente", Tarefa(depois, "Comprar alianças").GetProperty("visibilidade").GetString());
        Assert.Equal("SoEu", Tarefa(depois, "Reservar o salão").GetProperty("visibilidade").GetString());
    }

    [Fact]
    public async Task Salvar_modelo_com_cliente_responsavel_e_so_eu_responde_400()
    {
        var dono = await Entrar();
        var modeloId = (await Ler(await dono.PostAsJsonAsync("/api/v1/modelos", new { nome = "Pacote", tipo = "Casamento" }))).GetProperty("id").GetGuid();

        // Critério 6: tarefa com Cliente e "Só eu" (explícito ou omitido), e item com Cliente.
        foreach (var tarefa in new object[]
        {
            new { titulo = "Enviar documentos", visibilidade = "SoEu", responsaveis = new[] { "Cliente" } },
            new { titulo = "Enviar documentos", responsaveis = new[] { "Organizer", "Cliente" } },
            new { titulo = "Montar lista", responsaveis = new[] { "Organizer" }, checklist = new[] { new { texto = "Padrinhos", responsavelPapel = "Cliente" } } },
        })
        {
            await AssertRecusa(await dono.PutAsJsonAsync($"/api/v1/modelos/{modeloId}", new { nome = "Pacote", tipo = "Casamento", tarefas = new[] { tarefa } }));
        }

        // Com Cliente ou Compartilhada, e "Só eu" sem a cliente, salva.
        var salvo = await Ler(await dono.PutAsJsonAsync($"/api/v1/modelos/{modeloId}", new
        {
            nome = "Pacote",
            tipo = "Casamento",
            tarefas = new object[]
            {
                new { titulo = "Enviar documentos", visibilidade = "Cliente", responsaveis = new[] { "Cliente" } },
                new { titulo = "Montar lista", visibilidade = "Compartilhada", responsaveis = new[] { "Organizer" }, checklist = new[] { new { texto = "Padrinhos", responsavelPapel = "Cliente" } } },
                new { titulo = "Conferir contrato", visibilidade = "SoEu", responsaveis = new[] { "Organizer" } },
            },
        }));
        Assert.Equal(3, salvo.GetProperty("tarefas").GetArrayLength());
    }

    [Fact]
    public async Task Migration_troca_so_eu_por_cliente_so_onde_a_cliente_e_responsavel()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        var url = $"/api/v1/eventos/{eventoId}/tarefas";
        var porResponsavel = (await Ler(await dono.PostAsJsonAsync(url, new { titulo = "Por responsável", visibilidade = "Cliente", responsaveis = new[] { new { papel = "Cliente" } } }))).GetProperty("id").GetGuid();
        var porItem = (await Ler(await dono.PostAsJsonAsync(url, new { titulo = "Por item", visibilidade = "Cliente", checklist = new object[] { new { texto = "Padrinhos", feito = false, responsavel = new { papel = "Cliente" } } } }))).GetProperty("id").GetGuid();
        var compartilhada = (await Ler(await dono.PostAsJsonAsync(url, new { titulo = "Compartilhada", visibilidade = "Compartilhada", responsaveis = new[] { new { papel = "Cliente" } } }))).GetProperty("id").GetGuid();
        var semCliente = (await Ler(await dono.PostAsJsonAsync(url, new { titulo = "Sem cliente", visibilidade = "SoEu", responsaveis = new[] { new { papel = "Organizer" } } }))).GetProperty("id").GetGuid();
        var modeloId = await CriarModelo(dono, "Cliente");
        var modeloSemCliente = (await Ler(await dono.PostAsJsonAsync("/api/v1/modelos", new { nome = "Sem cliente", tipo = "Casamento" }))).GetProperty("id").GetGuid();
        await Ler(await dono.PutAsJsonAsync($"/api/v1/modelos/{modeloSemCliente}", new
        {
            nome = "Sem cliente",
            tipo = "Casamento",
            tarefas = new object[] { new { titulo = "Só a dona", visibilidade = "SoEu", responsaveis = new[] { "Organizer" } } },
        }));

        // Dados antigos: tudo "Só eu", como era possível gravar antes da regra.
        await ExecutarAsync($"""UPDATE "Tarefas" SET "Visibilidade" = 'SoEu' WHERE "EventoId" = '{eventoId}' AND "Titulo" IN ('Por responsável', 'Por item')""");
        await ExecutarAsync($"""UPDATE "TarefaModelo" SET "Visibilidade" = 'SoEu' WHERE "ModeloId" IN ('{modeloId}', '{modeloSemCliente}')""");

        await ExecutarAsync(VisibilidadeDaClienteResponsavel.SqlDeDados);

        // Critério 7: troca onde a cliente é responsável (da tarefa ou de um item); o resto não muda.
        var tarefas = await Ler(await dono.GetAsync(url));
        Assert.Equal("Cliente", Tarefa(tarefas, "Por responsável").GetProperty("visibilidade").GetString());
        Assert.Equal("Cliente", Tarefa(tarefas, "Por item").GetProperty("visibilidade").GetString());
        Assert.Equal("Compartilhada", Tarefa(tarefas, "Compartilhada").GetProperty("visibilidade").GetString());
        Assert.Equal("SoEu", Tarefa(tarefas, "Sem cliente").GetProperty("visibilidade").GetString());
        var doModelo = (await Ler(await dono.GetAsync($"/api/v1/modelos/{modeloId}"))).GetProperty("tarefas");
        Assert.Equal("Cliente", Tarefa(doModelo, "Enviar documentos").GetProperty("visibilidade").GetString());
        Assert.Equal("Cliente", Tarefa(doModelo, "Montar lista").GetProperty("visibilidade").GetString());
        Assert.Equal("SoEu", Tarefa(doModelo, "Conferir contrato").GetProperty("visibilidade").GetString());
        Assert.Equal("SoEu", Tarefa((await Ler(await dono.GetAsync($"/api/v1/modelos/{modeloSemCliente}"))).GetProperty("tarefas"), "Só a dona").GetProperty("visibilidade").GetString());

        // Rodar de novo não muda nada (e depois da migration editar a tarefa antiga não dá 400).
        await ExecutarAsync(VisibilidadeDaClienteResponsavel.SqlDeDados);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/tarefas/{porResponsavel}", Edicao("Por responsável"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/tarefas/{porItem}", Edicao("Por item"))).StatusCode);
        Assert.NotEqual(Guid.Empty, compartilhada);
        Assert.NotEqual(Guid.Empty, semCliente);
    }

    [Fact]
    public async Task Outra_conta_e_assistente_fora_do_alcance_recebem_404()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var marcado = await CriarEvento(dono);
        var fora = await CriarEvento(dono);
        var tarefaFora = (await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{fora}/tarefas", new { titulo = "Da cliente", visibilidade = "Cliente", responsaveis = new[] { new { papel = "Cliente" } } }))).GetProperty("id").GetGuid();
        var pedido = new { titulo = "Invadida", visibilidade = "Cliente", responsaveis = new[] { new { papel = "Cliente" } } };
        var invalido = new { titulo = "Invadida", visibilidade = "SoEu", responsaveis = new[] { new { papel = "Cliente" } } };

        // Critério 16: a conta B não cria nem edita tarefa da A, nem com o pedido que seria recusado (404 antes do 400).
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync($"/api/v1/eventos/{marcado}/tarefas", pedido)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync($"/api/v1/eventos/{marcado}/tarefas", invalido)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PutAsJsonAsync($"/api/v1/tarefas/{tarefaFora}", Edicao("Invadida", visibilidade: "SoEu", responsaveis: new[] { new { papel = "Cliente" } }))).StatusCode);

        // Assistente "só os dela": evento em que não está marcada responde 404; no marcado vale a mesma regra.
        var (assistente, assistenteId) = await ConvidarSoDela(dono);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { assistenteId } })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.PostAsJsonAsync($"/api/v1/eventos/{fora}/tarefas", pedido)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.PutAsJsonAsync($"/api/v1/tarefas/{tarefaFora}", Edicao("Invadida", visibilidade: "Cliente", responsaveis: new[] { new { papel = "Cliente" } }))).StatusCode);
        await AssertRecusa(await assistente.PostAsJsonAsync($"/api/v1/eventos/{marcado}/tarefas", invalido));
        Assert.Equal(HttpStatusCode.OK, (await assistente.PostAsJsonAsync($"/api/v1/eventos/{marcado}/tarefas", pedido)).StatusCode);
    }

    [Fact]
    public async Task Area_traz_o_membro_id_so_para_a_assistente()
    {
        var dono = await Entrar();
        var (assistente, assistenteId) = await ConvidarSoDela(dono);

        // Critério 12 (parte da API): a tela grava "Assistente:<id>" no botão "Eu".
        var daAssistente = await Ler(await assistente.GetAsync("/api/v1/conta/area"));
        Assert.Equal(assistenteId, daAssistente.GetProperty("membroId").GetGuid());
        var daDona = await Ler(await dono.GetAsync("/api/v1/conta/area"));
        Assert.Equal(JsonValueKind.Null, daDona.GetProperty("membroId").ValueKind);

        using var semLogin = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await semLogin.GetAsync("/api/v1/conta/area")).StatusCode);
    }

    private static async Task AssertRecusa(HttpResponseMessage resposta)
    {
        var corpo = await resposta.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains(Mensagem, corpo, StringComparison.Ordinal);
    }

    private static JsonElement Tarefa(JsonElement lista, string titulo) =>
        lista.EnumerateArray().Single(item => item.GetProperty("titulo").GetString() == titulo);

    private static object Edicao(string titulo, string? visibilidade = null, object? responsaveis = null, object? checklist = null) => new
    {
        titulo,
        situacao = "Pendente",
        visibilidade,
        responsaveis,
        checklist,
    };

    private static async Task<Guid> CriarEvento(HttpClient dono) =>
        (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = "Ana", segundoNome = "Bia" }))).GetProperty("id").GetGuid();

    /// <summary>Modelo com tarefa da cliente, tarefa com item da cliente e tarefa só da dona.</summary>
    private static async Task<Guid> CriarModelo(HttpClient dono, string visibilidade)
    {
        var modeloId = (await Ler(await dono.PostAsJsonAsync("/api/v1/modelos", new { nome = $"Pacote {Guid.NewGuid():N}"[..20], tipo = "Casamento" }))).GetProperty("id").GetGuid();
        await Ler(await dono.PutAsJsonAsync($"/api/v1/modelos/{modeloId}", new
        {
            nome = $"Pacote {Guid.NewGuid():N}"[..20],
            tipo = "Casamento",
            tarefas = new object[]
            {
                new { titulo = "Enviar documentos", visibilidade, responsaveis = new[] { "Organizer", "Cliente" } },
                new { titulo = "Montar lista", visibilidade, responsaveis = new[] { "Organizer" }, checklist = new[] { new { texto = "Padrinhos", responsavelPapel = "Cliente" } } },
                new { titulo = "Conferir contrato", visibilidade = "SoEu", responsaveis = new[] { "Organizer" } },
            },
        }));
        return modeloId;
    }

    private async Task ExecutarAsync(string sql)
    {
        await using var banco = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_banco.Conexao).Options);
        await banco.Database.ExecuteSqlRawAsync(sql);
    }

    /// <summary>Assistente num grupo com todos os módulos que vê só os eventos em que está marcada.</summary>
    private async Task<(HttpClient Cliente, Guid MembroId)> ConvidarSoDela(HttpClient dono)
    {
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        var grupo = await Ler(await dono.PostAsJsonAsync("/api/v1/grupos-acesso", new
        {
            nome = $"Grupo {Guid.NewGuid():N}"[..20],
            veTodosEventos = false,
            permissoes = Modulos.Select(modulo => new { modulo, ver = true, editar = true, excluir = true }).ToArray(),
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
