using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-072 (card #85): tipo de evento "Outro" com nome livre, no evento, na oportunidade, no lead público e no modelo.</summary>
[Collection(ColecaoApi.Nome)]
public class TipoEventoOutroFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public TipoEventoOutroFluxoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Criar_evento_outro_guarda_o_nome_livre_e_aparece_na_lista_e_no_filtro()
    {
        var dono = await Entrar();
        var outro = await CriarOutro(dono, "Bodas de prata", "Bodas de prata de Rosa e Luís");
        var casamento = (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = "Ana", segundoNome = "Bia" }))).GetProperty("id").GetGuid();

        // Critério 1.
        var detalhe = await Ler(await dono.GetAsync($"/api/v1/eventos/{outro}"));
        Assert.Equal("Outro", detalhe.GetProperty("tipo").GetString());
        Assert.Equal("Bodas de prata", detalhe.GetProperty("tipoOutro").GetString());
        Assert.Equal("Bodas de prata de Rosa e Luís", detalhe.GetProperty("nome").GetString());

        // Critério 7: a lista traz o nome livre e o filtro "Outro" traz só os "Outro".
        var lista = await Ler(await dono.GetAsync("/api/v1/eventos?tipo=Outro"));
        var ids = lista.EnumerateArray().Select(item => item.GetProperty("id").GetGuid()).ToArray();
        Assert.Equal([outro], ids);
        Assert.Equal("Bodas de prata", lista[0].GetProperty("tipoOutro").GetString());
        var todos = await Ler(await dono.GetAsync("/api/v1/eventos"));
        Assert.Equal(2, todos.GetArrayLength());
        var doCasamento = todos.EnumerateArray().Single(item => item.GetProperty("id").GetGuid() == casamento);
        Assert.Equal(JsonValueKind.Null, doCasamento.GetProperty("tipoOutro").ValueKind);
    }

    [Fact]
    public async Task Nome_livre_do_tipo_e_obrigatorio_tem_40_caracteres_no_maximo_e_uma_linha_so()
    {
        var dono = await Entrar();

        // Critérios 2 e 3.
        await AssertRecusaCriacao(dono, new { tipo = "Outro", primeiroNome = "Festa" }, "Informe o tipo do evento.");
        await AssertRecusaCriacao(dono, new { tipo = "Outro", tipoOutro = "   ", primeiroNome = "Festa" }, "Informe o tipo do evento.");
        await AssertRecusaCriacao(dono, new { tipo = "Outro", tipoOutro = new string('a', 41), primeiroNome = "Festa" }, "O tipo do evento pode ter até 40 caracteres.");
        await AssertRecusaCriacao(dono, new { tipo = "Outro", tipoOutro = "Bodas\nde prata", primeiroNome = "Festa" }, "Use só letras, números e pontuação no tipo do evento.");
        await AssertRecusaCriacao(dono, new { tipo = "Outro", tipoOutro = "Bodas\tde prata", primeiroNome = "Festa" }, "Use só letras, números e pontuação no tipo do evento.");
        Assert.Equal(0, (await Ler(await dono.GetAsync("/api/v1/eventos"))).GetArrayLength());

        var noLimite = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Outro", tipoOutro = new string('a', 40), primeiroNome = "Festa" }));
        Assert.Equal(40, noLimite.GetProperty("tipoOutro").GetString()!.Length);

        // Nome igual ao de um tipo existente não bloqueia, e espaços das pontas saem.
        var repetido = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Outro", tipoOutro = "  Casamento ", primeiroNome = "Festa 2" }));
        Assert.Equal("Casamento", repetido.GetProperty("tipoOutro").GetString());

        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = 99, primeiroNome = "Festa" })).StatusCode);
    }

    [Fact]
    public async Task Tipo_diferente_de_outro_ignora_o_nome_livre()
    {
        var dono = await Entrar();

        // Critério 6.
        var criado = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Aniversario", tipoOutro = "Bodas de prata", primeiroNome = "Helena" }));
        Assert.Equal(JsonValueKind.Null, criado.GetProperty("tipoOutro").ValueKind);
        var eventoId = criado.GetProperty("id").GetGuid();

        var editado = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Edicao("Helena 50", "Chá revelação")));
        Assert.Equal("Aniversario", editado.GetProperty("tipo").GetString());
        Assert.Equal(JsonValueKind.Null, editado.GetProperty("tipoOutro").ValueKind);
    }

    [Fact]
    public async Task Editar_so_muda_o_nome_livre_o_tipo_continua_outro()
    {
        var dono = await Entrar();
        var eventoId = await CriarOutro(dono, "Bodas de prata", "Bodas de Rosa e Luís");

        // Critério 5: o `tipo` do pedido é ignorado na edição.
        var editado = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", new
        {
            nome = "Bodas de Rosa e Luís",
            primeiroNome = "Bodas de Rosa e Luís",
            tipo = "Casamento",
            tipoOutro = "Chá revelação",
            data = "2027-03-10",
        }));
        Assert.Equal("Outro", editado.GetProperty("tipo").GetString());
        Assert.Equal("Chá revelação", editado.GetProperty("tipoOutro").GetString());
        var lista = await Ler(await dono.GetAsync("/api/v1/eventos?tipo=Outro"));
        Assert.Equal("Chá revelação", lista[0].GetProperty("tipoOutro").GetString());

        // Sem o nome livre, vazio ou comprido demais, a edição recusa e nada muda.
        foreach (var (tipoOutro, mensagem) in new (string?, string)[]
        {
            (null, "Informe o tipo do evento."),
            (" ", "Informe o tipo do evento."),
            (new string('x', 41), "O tipo do evento pode ter até 40 caracteres."),
            ("a\nb", "Use só letras, números e pontuação no tipo do evento."),
        })
        {
            var recusa = await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Edicao("Bodas de Rosa e Luís", tipoOutro));
            Assert.Equal(HttpStatusCode.BadRequest, recusa.StatusCode);
            Assert.Contains(mensagem, await recusa.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }

        Assert.Equal("Chá revelação", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"))).GetProperty("tipoOutro").GetString());

        // A prévia do aviso ao cliente aceita o campo e o ignora: trocar o nome do tipo não é mudança avisada.
        var previa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca/previa", Edicao("Bodas de Rosa e Luís", "Outro nome qualquer")));
        Assert.Empty(previa.GetProperty("mudancas").EnumerateArray());
    }

    [Fact]
    public async Task Evento_outro_usa_um_local_so_no_lead_contratado_e_herda_o_nome_livre_da_oportunidade()
    {
        var dono = await Entrar();
        var lead = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Bodas Marina",
            estagio = "Contato inicial",
            tipoEvento = "Outro",
            tipoEventoOutro = "Bodas de ouro",
            dataPrevista = "2027-03-10",
            localRecepcao = "Salão Azul",
            enderecoRecepcao = "Rua das Flores",
            contatos = new[] { new { nome = "Marina", telefone = "11955554444", email = "marina@ex.com" } },
        }));
        var leadId = lead.GetProperty("id").GetGuid();
        Assert.Equal("Outro", lead.GetProperty("tipoEvento").GetString());
        Assert.Equal("Bodas de ouro", lead.GetProperty("tipoEventoOutro").GetString());
        await Ler(await dono.PostAsJsonAsync($"/api/v1/oportunidades/{leadId}/mover", new { estagio = "Contratado" }));

        // Critério 10: sem `tipoOutro` no pedido, vale o da oportunidade; o local vai para a recepção.
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Outro", primeiroNome = "Bodas Marina", oportunidadeId = leadId }));
        Assert.Equal("Bodas de ouro", evento.GetProperty("tipoOutro").GetString());
        Assert.Equal("Salão Azul", evento.GetProperty("recepcao").GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, evento.GetProperty("cerimonia").GetProperty("nome").ValueKind);

        // O que o pedido traz (o modal deixa ajustar) vale mais que o da oportunidade.
        var outroLead = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Chá Lia",
            estagio = "Contratado",
            tipoEvento = "Outro",
            tipoEventoOutro = "Chá de bebê",
            contatos = new[] { new { nome = "Lia", telefone = "11955554445", email = "lia@ex.com" } },
        }));
        var ajustado = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Outro", tipoOutro = "Chá revelação", primeiroNome = "Chá Lia", oportunidadeId = outroLead.GetProperty("id").GetGuid() }));
        Assert.Equal("Chá revelação", ajustado.GetProperty("tipoOutro").GetString());
    }

    [Fact]
    public async Task Oportunidade_outro_exige_o_nome_livre_filtra_por_outro_e_e_da_propria_conta()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        object Corpo(string? tipoEvento, string? outro) => new
        {
            nome = "Lead " + Guid.NewGuid().ToString("N")[..6],
            estagio = "Contato inicial",
            tipoEvento,
            tipoEventoOutro = outro,
            contatos = new[] { new { nome = "Marina", telefone = "11955554444", email = "marina@ex.com" } },
        };

        foreach (var (outro, mensagem) in new (string?, string)[]
        {
            (null, "Informe o tipo do evento."),
            ("   ", "Informe o tipo do evento."),
            (new string('a', 41), "O tipo do evento pode ter até 40 caracteres."),
            ("Bodas\nde ouro", "Use só letras, números e pontuação no tipo do evento."),
        })
        {
            var recusa = await dono.PostAsJsonAsync("/api/v1/oportunidades", Corpo("Outro", outro));
            Assert.Equal(HttpStatusCode.BadRequest, recusa.StatusCode);
            Assert.Contains(mensagem, await recusa.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        }

        // Tipo comum ignora o nome livre; sem tipo, a oportunidade segue sem ele.
        var casamento = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", Corpo("Casamento", "Bodas de ouro")));
        Assert.Equal(JsonValueKind.Null, casamento.GetProperty("tipoEventoOutro").ValueKind);
        var semTipo = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", Corpo(null, "Bodas de ouro")));
        Assert.Equal(JsonValueKind.Null, semTipo.GetProperty("tipoEventoOutro").ValueKind);

        var criada = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", Corpo("Outro", " Bodas de ouro ")));
        var id = criada.GetProperty("id").GetGuid();
        Assert.Equal("Bodas de ouro", criada.GetProperty("tipoEventoOutro").GetString());

        var filtrada = await Ler(await dono.GetAsync("/api/v1/oportunidades?tipoEvento=Outro"));
        Assert.Equal([id], filtrada.EnumerateArray().Select(item => item.GetProperty("id").GetGuid()).ToArray());

        // Trocar o tipo na edição limpa o nome livre.
        var editada = await Ler(await dono.PutAsJsonAsync($"/api/v1/oportunidades/{id}", new
        {
            nome = criada.GetProperty("nome").GetString(),
            estagio = "Contato inicial",
            tipoEvento = "Aniversario",
            tipoEventoOutro = "Bodas de ouro",
            contatos = new[] { new { nome = "Marina", telefone = "11955554444", email = "marina@ex.com" } },
        }));
        Assert.Equal(JsonValueKind.Null, editada.GetProperty("tipoEventoOutro").ValueKind);

        // Critério 14: outra conta não vê nem edita, e a lista dela vem vazia.
        Assert.Equal(HttpStatusCode.NotFound, (await outra.GetAsync($"/api/v1/oportunidades/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PutAsJsonAsync($"/api/v1/oportunidades/{id}", Corpo("Outro", "Invadido"))).StatusCode);
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/oportunidades?tipoEvento=Outro"))).EnumerateArray());
    }

    [Fact]
    public async Task Lead_publico_outro_nasce_com_o_nome_livre_e_sem_ele_e_recusado()
    {
        var dono = await Entrar();
        var contaId = ContaId(dono);
        var publico = _banco.Fabrica.CreateClient();
        object Lead(string? tipoEvento, string? outro) => new
        {
            contatoNome = "Marina",
            telefone = "11988887777",
            email = "marina@ex.com",
            tipoEvento,
            tipoEventoOutro = outro,
        };

        // Critério 11.
        var lead = await LerLead(dono, await publico.PostAsJsonAsync($"/api/v1/public/leads/{contaId}", Lead("Outro", "Chá revelação")));
        Assert.Equal("Chá revelação Marina", lead.GetProperty("nome").GetString());
        Assert.Equal("Outro", lead.GetProperty("tipoEvento").GetString());
        Assert.Equal("Chá revelação", lead.GetProperty("tipoEventoOutro").GetString());

        var semTexto = await publico.PostAsJsonAsync($"/api/v1/public/leads/{contaId}", Lead("Outro", null));
        Assert.Equal(HttpStatusCode.BadRequest, semTexto.StatusCode);
        Assert.Contains("Informe o tipo do evento.", await semTexto.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.BadRequest, (await publico.PostAsJsonAsync($"/api/v1/public/leads/{contaId}", Lead("Outro", new string('a', 41)))).StatusCode);

        // Tipo comum: o nome livre é ignorado e o nome da oportunidade segue como hoje.
        var comum = await LerLead(dono, await publico.PostAsJsonAsync($"/api/v1/public/leads/{contaId}", Lead("QuinzeAnos", "Chá revelação")));
        Assert.Equal("15 anos Marina", comum.GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, comum.GetProperty("tipoEventoOutro").ValueKind);
    }

    [Fact]
    public async Task Modelo_de_evento_outro_aplica_so_em_evento_outro()
    {
        var dono = await Entrar();
        var modelo = await Ler(await dono.PostAsJsonAsync("/api/v1/modelos", new { nome = "Pacote outro", tipo = "Outro" }));
        var modeloId = modelo.GetProperty("id").GetGuid();
        Assert.Equal("Outro", modelo.GetProperty("tipo").GetString());
        await Ler(await dono.PutAsJsonAsync($"/api/v1/modelos/{modeloId}", new
        {
            nome = "Pacote outro",
            tipo = "Outro",
            servicos = new[] { new { chave = "s1", nome = "Buffet", valorEstimado = 25000m } },
            tarefas = new object[] { new { titulo = "Provar o menu", servico = "Buffet" } },
        }));

        // Critério 12: aplica em qualquer evento "Outro", seja qual for o nome livre; em outro tipo, 404.
        var bodas = await CriarOutro(dono, "Bodas de prata", "Bodas de prata");
        var cha = await CriarOutro(dono, "Chá revelação", "Chá revelação");
        var casamento = (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = "Ana", segundoNome = "Bia" }))).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/eventos/{bodas}/aplicar-modelo", new { modeloId })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/eventos/{cha}/aplicar-modelo", new { modeloId })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dono.PostAsJsonAsync($"/api/v1/eventos/{casamento}/aplicar-modelo", new { modeloId })).StatusCode);
    }

    [Fact]
    public async Task Outra_conta_e_assistente_fora_do_alcance_recebem_404_no_evento_outro()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var marcado = await CriarOutro(dono, "Bodas de prata", "Bodas de prata");
        var fora = await CriarOutro(dono, "Chá revelação", "Chá revelação");

        // Critério 14.
        Assert.Equal(HttpStatusCode.NotFound, (await outra.GetAsync($"/api/v1/eventos/{marcado}")).StatusCode);
        var invasao = await outra.PutAsJsonAsync($"/api/v1/eventos/{marcado}", Edicao("Invadido", "Invadido"));
        Assert.Equal(HttpStatusCode.NotFound, invasao.StatusCode);
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/eventos?tipo=Outro"))).EnumerateArray());
        Assert.Empty((await Ler(await outra.GetAsync("/api/v1/eventos"))).EnumerateArray());
        Assert.Equal("Bodas de prata", (await Ler(await dono.GetAsync($"/api/v1/eventos/{marcado}"))).GetProperty("tipoOutro").GetString());

        // Critério 15: assistente "só os dela" não vê nem edita o evento "Outro" em que não está marcada.
        var (assistente, assistenteId) = await ConvidarSoDela(dono);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{marcado}/assistentes", new { assistentes = new[] { assistenteId } })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await assistente.GetAsync($"/api/v1/eventos/{marcado}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.GetAsync($"/api/v1/eventos/{fora}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await assistente.PutAsJsonAsync($"/api/v1/eventos/{fora}", Edicao("Fora do alcance", "Fora do alcance"))).StatusCode);
        var lista = await Ler(await assistente.GetAsync("/api/v1/eventos?tipo=Outro"));
        Assert.Equal([marcado], lista.EnumerateArray().Select(item => item.GetProperty("id").GetGuid()).ToArray());
        Assert.Equal("Chá revelação", (await Ler(await dono.GetAsync($"/api/v1/eventos/{fora}"))).GetProperty("tipoOutro").GetString());
    }

    [Fact]
    public async Task Nome_livre_do_tipo_nao_vai_para_o_log()
    {
        var dono = await Entrar();
        var unico = $"Zeferina{Guid.NewGuid():N}"[..20];

        // Critério 16: criação, edição, recusa por tamanho e lead público.
        var eventoId = await CriarOutro(dono, unico, "Festa");
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Edicao("Festa", unico + "2"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Outro", tipoOutro = unico + unico + "x", primeiroNome = "Festa" })).StatusCode);
        await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Lead log",
            estagio = "Contato inicial",
            tipoEvento = "Outro",
            tipoEventoOutro = unico + "3",
            contatos = new[] { new { nome = "Marina", telefone = "11955554444", email = "marina@ex.com" } },
        }));
        await Ler(await _banco.Fabrica.CreateClient().PostAsJsonAsync($"/api/v1/public/leads/{ContaId(dono)}", new
        {
            contatoNome = "Marina",
            telefone = "11988887777",
            tipoEvento = "Outro",
            tipoEventoOutro = unico + "4",
        }));

        Assert.DoesNotContain(_banco.Fabrica.Logs.Linhas, linha => linha.Contains(unico, StringComparison.Ordinal));
    }

    private static async Task AssertRecusaCriacao(HttpClient dono, object pedido, string mensagem)
    {
        var resposta = await dono.PostAsJsonAsync("/api/v1/eventos", pedido);
        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains(mensagem, await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    private static object Edicao(string nome, string? tipoOutro) => new
    {
        nome,
        primeiroNome = nome,
        tipoOutro,
        data = "2027-03-10",
    };

    private static async Task<Guid> CriarOutro(HttpClient dono, string tipoOutro, string nome)
    {
        var criado = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Outro", tipoOutro, primeiroNome = nome }));
        return criado.GetProperty("id").GetGuid();
    }

    private static string ContaId(HttpClient cliente)
    {
        var token = cliente.DefaultRequestHeaders.Authorization!.Parameter!;
        var payload = token.Split('.')[1];
        var padded = payload.PadRight(payload.Length + (4 - payload.Length % 4) % 4, '=');
        var json = JsonDocument.Parse(Convert.FromBase64String(padded.Replace('-', '+').Replace('_', '/')));
        return json.RootElement.GetProperty("sub").GetString()!;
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

    /// <summary>O lead público devolve só o id (card #121); a assessoria lê a oportunidade completa.</summary>
    private static async Task<JsonElement> LerLead(HttpClient dono, HttpResponseMessage resposta)
    {
        var id = (await Ler(resposta)).GetProperty("id").GetGuid();
        return await Ler(await dono.GetAsync($"/api/v1/oportunidades/{id}"));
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
