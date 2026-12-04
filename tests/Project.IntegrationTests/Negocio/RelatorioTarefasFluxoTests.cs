using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Project.Domain.Comum;
using Project.Infrastructure.Persistencia;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-082 §12: data de conclusão da tarefa, relatório de tarefas (cliente e interno) e envio por e-mail.</summary>
[Collection(ColecaoApi.Nome)]
public class RelatorioTarefasFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public RelatorioTarefasFluxoTests(BancoFixture banco) => _banco = banco;

    private static DateOnly Hoje => HorarioBrasil.Data(DateTimeOffset.UtcNow);

    [Fact]
    public async Task Concluir_grava_a_data_e_reabrir_limpa()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        var tarefaId = await CriarTarefa(dono, eventoId, "Reservar salão", "Compartilhada", "Organizer", Hoje);

        Assert.Null(await ConcluidaEm(tarefaId));
        await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}/conclusao", new { concluida = true }));
        var primeira = await ConcluidaEm(tarefaId);
        Assert.NotNull(primeira);

        // Editar a tarefa já concluída mantém a data da conclusão.
        await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}", new { titulo = "Reservar o salão", situacao = "Concluida" }));
        Assert.Equal(primeira, await ConcluidaEm(tarefaId));

        await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}/conclusao", new { concluida = false }));
        Assert.Null(await ConcluidaEm(tarefaId));

        // Pelo formulário (situação Concluída) também grava.
        await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}", new { titulo = "Reservar o salão", situacao = "Concluida" }));
        Assert.NotNull(await ConcluidaEm(tarefaId));
    }

    [Fact]
    public async Task Relatorio_para_a_cliente_so_tem_tarefas_visiveis_e_responsavel_pelo_papel()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        await CriarTarefa(dono, eventoId, "Enviar documentos", "Cliente", "Cliente", Hoje.AddDays(3));
        await CriarTarefa(dono, eventoId, "Fechar o buffet", "Compartilhada", "Organizer", Hoje.AddDays(2));
        await CriarTarefa(dono, eventoId, "Conferir margem", "SoEu", "Organizer", Hoje.AddDays(1));
        var feita = await CriarTarefa(dono, eventoId, "Escolher o local", "Compartilhada", "Organizer", Hoje);
        await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{feita}/conclusao", new { concluida = true }));
        await CriarTarefa(dono, eventoId, "Contratar a banda", "Cliente", "Organizer", Hoje.AddDays(-1));
        var periodo = $"inicio={Hoje.AddDays(-3):yyyy-MM-dd}&fim={Hoje.AddDays(3):yyyy-MM-dd}";

        var relatorio = await Ler(await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}&{periodo}"));

        Assert.Equal("Cliente", relatorio.GetProperty("publico").GetString());
        Assert.DoesNotContain("Conferir margem", relatorio.GetRawText(), StringComparison.Ordinal);
        var resumo = relatorio.GetProperty("resumo");
        Assert.Equal(4, resumo.GetProperty("total").GetInt32());
        Assert.Equal(1, resumo.GetProperty("concluidas").GetInt32());
        Assert.Equal(1, resumo.GetProperty("concluidasNoPeriodo").GetInt32());
        Assert.Equal(1, resumo.GetProperty("atrasadas").GetInt32());
        Assert.Equal(1, resumo.GetProperty("comCliente").GetInt32());
        Assert.Equal(["Enviar documentos"], Titulos(relatorio, "comCliente"));
        Assert.Equal(["Escolher o local"], Titulos(relatorio, "concluidas"));
        Assert.Equal(["Fechar o buffet"], Titulos(relatorio, "proximas"));
        Assert.Equal(["Contratar a banda"], Titulos(relatorio, "atrasadas"));
        Assert.Equal(["Cliente"], Responsaveis(relatorio, "comCliente"));
        Assert.Equal(["Equipe da assessoria"], Responsaveis(relatorio, "proximas"));
        Assert.Equal(Hoje.AddDays(10).ToString("yyyy-MM-dd"), relatorio.GetProperty("proximoFim").GetString());
        Assert.Equal("Ana & Bia", relatorio.GetProperty("evento").GetProperty("nome").GetString());

        // Uso interno: todas as tarefas, responsável pelo nome.
        var interno = await Ler(await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}&{periodo}&publico=interno"));
        Assert.Equal(5, interno.GetProperty("resumo").GetProperty("total").GetInt32());
        Assert.Contains("Conferir margem", Titulos(interno, "proximas"));
        Assert.DoesNotContain("Equipe da assessoria", interno.GetRawText(), StringComparison.Ordinal);
        Assert.Equal(0, interno.GetProperty("contatos").GetArrayLength());

        // Sem período: o evento inteiro.
        var inteiro = await Ler(await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}"));
        Assert.Equal(JsonValueKind.Null, inteiro.GetProperty("inicio").ValueKind);
        Assert.Equal(4, inteiro.GetProperty("todas").GetArrayLength());

        // Planilha: a mesma lista da cliente, em .xlsx, com o cabeçalho na linha 4.
        var resposta = await dono.GetAsync($"/api/v1/relatorios/tarefas/exportar?eventoId={eventoId}");
        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", resposta.Content.Headers.ContentType?.MediaType);
        using var livro = new ClosedXML.Excel.XLWorkbook(await resposta.Content.ReadAsStreamAsync());
        var aba = livro.Worksheet("Tarefas");
        Assert.Equal("Relatório de tarefas · Ana & Bia", aba.Cell(1, 1).GetString());
        Assert.Equal("Tarefa", aba.Cell(4, 2).GetString());
        var titulos = Enumerable.Range(5, 4).Select(linha => aba.Cell(linha, 2).GetString()).ToArray();
        Assert.DoesNotContain("Conferir margem", titulos);
        Assert.Equal("Total · 4 tarefas", aba.Cell(9, 1).GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.GetAsync($"/api/v1/relatorios/tarefas/exportar?eventoId={eventoId}&publico=todos")).StatusCode);
    }

    [Fact]
    public async Task Pedidos_invalidos_respondem_400()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);

        Assert.Equal(HttpStatusCode.BadRequest, (await dono.GetAsync("/api/v1/relatorios/tarefas")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}&publico=todos")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}&inicio=2026-12-01")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}&inicio=2026-12-07&fim=2026-12-01")).StatusCode);

        // Todos os eventos só no uso interno.
        var todos = await Ler(await dono.GetAsync("/api/v1/relatorios/tarefas?publico=interno"));
        Assert.Equal(JsonValueKind.Null, todos.GetProperty("evento").ValueKind);
    }

    [Fact]
    public async Task Enviar_manda_o_email_so_para_clientes_do_evento_com_email()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        await CriarTarefa(dono, eventoId, "Enviar documentos", "Cliente", "Cliente", Hoje.AddDays(3));
        await CriarTarefa(dono, eventoId, "Conferir margem", "SoEu", "Organizer", Hoje.AddDays(1));
        var email = $"noiva-{Guid.NewGuid():N}@aralu.test";
        var noiva = await CriarCliente(dono, "Ana", email, "11988887777", eventoId);
        var semEmail = await CriarCliente(dono, "Bia", $"bia-{Guid.NewGuid():N}@aralu.test", "11977776666", eventoId);
        // Cadastro antigo, de antes de o e-mail ser obrigatório.
        await ExecutarAsync($"""UPDATE "Clientes" SET "Email" = '' WHERE "Id" = '{semEmail}'""");
        var deFora = await CriarCliente(dono, "Carla", $"carla-{Guid.NewGuid():N}@aralu.test", "11966665555", null);

        var relatorio = await Ler(await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}"));
        var contatos = relatorio.GetProperty("contatos").EnumerateArray().ToArray();
        Assert.Equal(2, contatos.Length);
        Assert.True(contatos[0].GetProperty("temEmail").GetBoolean());
        Assert.Equal("5511988887777", contatos[0].GetProperty("whatsApp").GetString());
        Assert.False(contatos[1].GetProperty("temEmail").GetBoolean());
        Assert.DoesNotContain(email, relatorio.GetRawText(), StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId, clientes = new[] { deFora } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId, clientes = new[] { semEmail } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId, clientes = Array.Empty<Guid>() })).StatusCode);
        Assert.DoesNotContain(_banco.Fabrica.Email.Mensagens, item => item.Email == email);

        var enviado = await Ler(await dono.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId, clientes = new[] { noiva }, recado = "Bom dia!" }));
        Assert.Equal(1, enviado.GetProperty("enviados").GetInt32());
        var mensagem = Assert.Single(_banco.Fabrica.Email.Mensagens, item => item.Email == email);
        Assert.Equal("Andamento do evento Ana & Bia", mensagem.Assunto);
        Assert.Contains("Precisamos de você (1)", mensagem.Corpo, StringComparison.Ordinal);
        Assert.Contains("Enviar documentos", mensagem.Corpo, StringComparison.Ordinal);
        Assert.Contains("Bom dia!", mensagem.Corpo, StringComparison.Ordinal);
        Assert.DoesNotContain("Conferir margem", mensagem.Corpo, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Outra_conta_e_assistente_fora_do_alcance_recebem_404()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var marcado = await CriarEvento(dono);
        var fora = await CriarEvento(dono);
        await CriarTarefa(dono, fora, "Do evento de fora", "Compartilhada", "Organizer", Hoje);
        var cliente = await CriarCliente(dono, "Ana", $"ana-{Guid.NewGuid():N}@aralu.test", "11988887777", fora);

        Assert.Equal(HttpStatusCode.NotFound, (await outra.GetAsync($"/api/v1/relatorios/tarefas?eventoId={marcado}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId = fora, clientes = new[] { cliente } })).StatusCode);

        var (assistente, assistenteId) = await ConvidarSoDela(dono);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { assistenteId } })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await assistente.GetAsync($"/api/v1/relatorios/tarefas?eventoId={marcado}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.GetAsync($"/api/v1/relatorios/tarefas?eventoId={fora}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId = fora, clientes = new[] { cliente } })).StatusCode);

        // Todos os eventos: só os liberados para ela.
        var todos = await Ler(await assistente.GetAsync("/api/v1/relatorios/tarefas?publico=interno"));
        Assert.DoesNotContain("Do evento de fora", todos.GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Membro_sem_o_modulo_tarefas_recebe_403()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);
        var (assistente, _) = await ConvidarSoDela(dono, ["Eventos"], veTodos: true);

        Assert.Equal(HttpStatusCode.Forbidden, (await assistente.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await assistente.PostAsJsonAsync("/api/v1/relatorios/tarefas/enviar", new { eventoId, clientes = new[] { Guid.NewGuid() } })).StatusCode);
    }

    private static string[] Titulos(JsonElement relatorio, string bloco) =>
        relatorio.GetProperty(bloco).EnumerateArray().Select(item => item.GetProperty("titulo").GetString()!).ToArray();

    private static string[] Responsaveis(JsonElement relatorio, string bloco) =>
        relatorio.GetProperty(bloco).EnumerateArray().SelectMany(item => item.GetProperty("responsaveis").EnumerateArray().Select(nome => nome.GetString()!)).Distinct().ToArray();

    private async Task ExecutarAsync(string sql)
    {
        await using var banco = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_banco.Conexao).Options);
        await banco.Database.ExecuteSqlRawAsync(sql);
    }

    private async Task<DateTimeOffset?> ConcluidaEm(Guid tarefaId)
    {
        await using var banco = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_banco.Conexao).Options);
        return await banco.Tarefas.AsNoTracking().Where(tarefa => tarefa.Id == tarefaId).Select(tarefa => tarefa.ConcluidaEm).SingleAsync();
    }

    private static async Task<Guid> CriarEvento(HttpClient dono) =>
        (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = "Ana", segundoNome = "Bia" }))).GetProperty("id").GetGuid();

    private static async Task<Guid> CriarTarefa(HttpClient dono, Guid eventoId, string titulo, string visibilidade, string papel, DateOnly prazo) =>
        (await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new
        {
            titulo,
            visibilidade,
            prazo = prazo.ToString("yyyy-MM-dd"),
            responsaveis = new[] { new { papel } },
        }))).GetProperty("id").GetGuid();

    private static async Task<Guid> CriarCliente(HttpClient dono, string nome, string email, string celular, Guid? eventoId)
    {
        var cliente = await Ler(await dono.PostAsJsonAsync("/api/v1/clientes", new { nome, papel = "Noiva", email, ddi = "+55", celular }));
        var id = cliente.GetProperty("id").GetGuid();
        if (eventoId is Guid evento)
        {
            await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{evento}/clientes", new { clienteId = id }));
        }

        return id;
    }

    /// <summary>Assistente num grupo com os módulos dados; por padrão todos, vendo só os eventos em que está marcada.</summary>
    private async Task<(HttpClient Cliente, Guid MembroId)> ConvidarSoDela(HttpClient dono, string[]? modulos = null, bool veTodos = false)
    {
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        var grupo = await Ler(await dono.PostAsJsonAsync("/api/v1/grupos-acesso", new
        {
            nome = $"Grupo {Guid.NewGuid():N}"[..20],
            veTodosEventos = veTodos,
            permissoes = (modulos ?? Modulos).Select(modulo => new { modulo, ver = true, editar = true, excluir = true }).ToArray(),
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
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao!.Token);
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
