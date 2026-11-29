using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-073 (card #86): o campo opcional "nome" do PUT /api/v1/eventos/{id} renomeia o evento; Nome 1 e Nome 2 não mudam o nome.</summary>
[Collection(ColecaoApi.Nome)]
public class EventoNomeTests
{
    private const string Senha = "ceu-de-junho-42";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public EventoNomeTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Renomear_casamento_muda_o_nome_e_os_nomes_do_casal_nao_mudam_o_nome()
    {
        var dono = await Entrar();
        var eventoId = await CriarCasamento(dono, "Ana", "Bia");
        Assert.Equal("Ana & Bia", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"))).GetProperty("nome").GetString());

        // Critérios 2 e 3: o nome do evento é só "nome"; Nome 1 e Nome 2 ficam como vieram.
        var editado = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: "Casamento Ana e Bia", primeiroNome: "Ana Souza", segundoNome: "Bia Lima")));
        Assert.Equal("Casamento Ana e Bia", editado.GetProperty("nome").GetString());
        Assert.Equal("Ana Souza", editado.GetProperty("primeiroNome").GetString());
        Assert.Equal("Bia Lima", editado.GetProperty("segundoNome").GetString());

        var lista = await Ler(await dono.GetAsync("/api/v1/eventos?nome=Casamento%20Ana%20e%20Bia"));
        Assert.Contains(lista.EnumerateArray(), item => item.GetProperty("id").GetGuid() == eventoId);
        var agenda = await Ler(await dono.GetAsync("/api/v1/agenda?de=2027-06-01&ate=2027-06-30"));
        Assert.Contains(agenda.EnumerateArray(), item => item.GetProperty("eventoId").GetGuid() == eventoId && item.GetProperty("descricao").GetString() == "Casamento Ana e Bia");

        // Mudar só Nome 1 e Nome 2 não mexe no nome do evento.
        var soCasal = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: "Casamento Ana e Bia", primeiroNome: "Ana", segundoNome: null)));
        Assert.Equal("Casamento Ana e Bia", soCasal.GetProperty("nome").GetString());
        Assert.Equal("Ana", soCasal.GetProperty("primeiroNome").GetString());
        Assert.Equal(JsonValueKind.Null, soCasal.GetProperty("segundoNome").ValueKind);
    }

    [Fact]
    public async Task Sem_nome_no_pedido_vale_a_regra_antiga()
    {
        var dono = await Entrar();
        var eventoId = await CriarCasamento(dono, "Ana", "Bia");

        // Critério 9.
        var editado = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: null, primeiroNome: "Ana", segundoNome: "Bruno")));
        Assert.Equal("Ana & Bruno", editado.GetProperty("nome").GetString());

        var umSo = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: null, primeiroNome: "Maria e João", segundoNome: null)));
        Assert.Equal("Maria e João", umSo.GetProperty("nome").GetString());

        var vazio = await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: null, primeiroNome: " ", segundoNome: " "));
        Assert.Equal(HttpStatusCode.BadRequest, vazio.StatusCode);
        Assert.Contains("Informe o nome.", await vazio.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Nome_vazio_longo_ou_com_quebra_de_linha_e_recusado_e_nada_muda()
    {
        var dono = await Entrar();
        var eventoId = await CriarCasamento(dono, "Ana", "Bia");

        await AssertRecusa(dono, eventoId, Pedido(nome: "   ", primeiroNome: "Ana", segundoNome: "Bia"), "Informe o nome do evento.");
        await AssertRecusa(dono, eventoId, Pedido(nome: new string('a', 201), primeiroNome: "Ana", segundoNome: "Bia"), "O nome do evento pode ter até 200 caracteres.");
        await AssertRecusa(dono, eventoId, Pedido(nome: "Casamento\nAna", primeiroNome: "Ana", segundoNome: "Bia"), "O nome do evento deve ter uma linha só.");
        await AssertRecusa(dono, eventoId, Pedido(nome: "Casamento\tAna", primeiroNome: "Ana", segundoNome: "Bia"), "O nome do evento deve ter uma linha só.");
        await AssertRecusa(dono, eventoId, Pedido(nome: "Casamento", primeiroNome: new string('a', 121), segundoNome: "Bia"), "Cada nome pode ter até 120 caracteres.");
        await AssertRecusa(dono, eventoId, Pedido(nome: "Casamento", primeiroNome: "Ana", segundoNome: new string('b', 121)), "Cada nome pode ter até 120 caracteres.");
        await AssertRecusa(dono, eventoId, Pedido(nome: null, primeiroNome: new string('a', 121), segundoNome: null), "Cada nome pode ter até 120 caracteres.");

        // O limite exato passa.
        var noLimite = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: new string('a', 200), primeiroNome: new string('b', 120), segundoNome: null)));
        Assert.Equal(200, noLimite.GetProperty("nome").GetString()!.Length);

        // Na criação, os mesmos limites valem (SPEC-073 §5.3.3 e §5.3.4).
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = new string('a', 121), segundoNome = "Bia" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = new string('a', 110), segundoNome = new string('b', 110) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Aniversario", primeiroNome = new string('a', 121) })).StatusCode);
    }

    [Fact]
    public async Task Outros_tipos_gravam_o_nome_em_primeiro_nome_e_zeram_o_segundo()
    {
        var dono = await Entrar();
        var criado = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Aniversario", primeiroNome = "Helena" }));
        var eventoId = criado.GetProperty("id").GetGuid();

        // Critério 8.
        var editado = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: "Aniversário de 50 anos da Helena", primeiroNome: "outro", segundoNome: "ignorado")));
        Assert.Equal("Aniversário de 50 anos da Helena", editado.GetProperty("nome").GetString());
        Assert.Equal("Aniversário de 50 anos da Helena", editado.GetProperty("primeiroNome").GetString());
        Assert.Equal(JsonValueKind.Null, editado.GetProperty("segundoNome").ValueKind);

        // Sem "nome", o outro tipo segue a regra antiga: o nome é o primeiro nome.
        var antigo = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: null, primeiroNome: "Helena 50", segundoNome: null)));
        Assert.Equal("Helena 50", antigo.GetProperty("nome").GetString());
    }

    [Fact]
    public async Task Renomear_nao_gera_mudanca_para_avisar_o_cliente_e_a_previa_aceita_o_campo()
    {
        var dono = await Entrar();
        var eventoId = await CriarCasamento(dono, "Ana", "Bia");

        // Critério 12: a prévia ignora "nome"; sem mudança de data, horário ou local, não há o que avisar.
        var previa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca/previa", Pedido(nome: "Outro nome", primeiroNome: "Ana", segundoNome: "Bia")));
        Assert.Empty(previa.GetProperty("mudancas").EnumerateArray());
        Assert.Equal("Ana & Bia", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"))).GetProperty("nome").GetString());
    }

    [Fact]
    public async Task Outra_conta_nao_renomeia_e_recebe_404()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var eventoId = await CriarCasamento(dono, "Ana", "Bia");

        // Critério 13.
        var resposta = await outra.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: "Invadido", primeiroNome: "Ana", segundoNome: "Bia"));
        Assert.Equal(HttpStatusCode.NotFound, resposta.StatusCode);
        var inexistente = await outra.PutAsJsonAsync($"/api/v1/eventos/{Guid.NewGuid()}", Pedido(nome: "Invadido", primeiroNome: "Ana", segundoNome: "Bia"));
        Assert.Equal(await inexistente.Content.ReadAsStringAsync(), await resposta.Content.ReadAsStringAsync());
        Assert.Equal("Ana & Bia", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"))).GetProperty("nome").GetString());

        using var semLogin = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await semLogin.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: "Anônimo", primeiroNome: "Ana", segundoNome: "Bia"))).StatusCode);
    }

    [Fact]
    public async Task Assistente_so_dela_renomeia_apenas_o_evento_em_que_esta_marcada()
    {
        var dono = await Entrar();
        var marcado = await CriarCasamento(dono, "Ana", "Bia");
        var outro = await CriarCasamento(dono, "Caio", "Davi");
        var (assistente, assistenteId) = await ConvidarSoDela(dono);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { assistenteId } })).StatusCode);

        // Critério 14.
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.PutAsJsonAsync($"/api/v1/eventos/{outro}", Pedido(nome: "Fora do alcance", primeiroNome: "Caio", segundoNome: "Davi"))).StatusCode);
        Assert.Equal("Caio & Davi", (await Ler(await dono.GetAsync($"/api/v1/eventos/{outro}"))).GetProperty("nome").GetString());

        var renomeado = await Ler(await assistente.PutAsJsonAsync($"/api/v1/eventos/{marcado}", Pedido(nome: "Casamento da Ana e da Bia", primeiroNome: "Ana", segundoNome: "Bia")));
        Assert.Equal("Casamento da Ana e da Bia", renomeado.GetProperty("nome").GetString());
    }

    [Fact]
    public async Task Nomes_do_evento_e_do_casal_nao_vao_para_o_log()
    {
        var dono = await Entrar();
        var unico = $"Zeferina{Guid.NewGuid():N}";
        var eventoId = await CriarCasamento(dono, "Ana", "Bia");

        // Critério 15.
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: $"Casamento {unico}", primeiroNome: $"Nome1{unico}", segundoNome: $"Nome2{unico}"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido(nome: $"{unico}{new string('x', 200)}", primeiroNome: "Ana", segundoNome: "Bia"))).StatusCode);

        Assert.DoesNotContain(_banco.Fabrica.Logs.Linhas, linha => linha.Contains(unico, StringComparison.Ordinal));
    }

    private static async Task AssertRecusa(HttpClient dono, Guid eventoId, object pedido, string mensagem)
    {
        var antes = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"));
        var resposta = await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", pedido);
        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains(mensagem, await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        var depois = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"));
        Assert.Equal(antes.GetProperty("nome").GetString(), depois.GetProperty("nome").GetString());
        Assert.Equal(antes.GetProperty("primeiroNome").GetString(), depois.GetProperty("primeiroNome").GetString());
    }

    private static object Pedido(string? nome, string? primeiroNome, string? segundoNome) => new
    {
        nome,
        primeiroNome,
        segundoNome,
        data = "2027-06-20",
        hora = "16:00:00",
        cerimonia = new { nome = "Igreja Matriz" },
        recepcao = new { nome = "Espaço Jardim" },
    };

    private static async Task<Guid> CriarCasamento(HttpClient dono, string primeiro, string segundo)
    {
        var criado = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = primeiro,
            segundoNome = segundo,
            data = "2027-06-20",
            hora = "16:00:00",
            cerimonia = new { nome = "Igreja Matriz" },
            recepcao = new { nome = "Espaço Jardim" },
        }));
        return criado.GetProperty("id").GetGuid();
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
