using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Conta;

/// <summary>
/// SPEC-076 (card #92): o servidor diz o motivo da recusa da senha, igual nos quatro fluxos, e os dois "verificar"
/// devolvem o e-mail do link sem receber a senha e sem revelar quem tem conta.
/// </summary>
[Collection(ColecaoApi.Nome)]
public class SenhaMotivoFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private const string MensagemR3d = "Palavras comuns ou de casamento com números em volta são fáceis de adivinhar.";
    private const string MensagemR3e = "Sequência de números com poucas letras é fácil de adivinhar.";
    private const string MensagemR2 = "Use pelo menos uma letra minúscula.";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public SenhaMotivoFluxoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Cadastro_recusa_com_a_mensagem_do_motivo_e_nunca_repete_a_senha()
    {
        var cliente = _banco.Fabrica.CreateClient();
        var email = Unico();
        var casos = new (string Senha, string Motivo, string Mensagem)[]
        {
            ("aralu2026!", "comum", MensagemR3d),
            ("12345678ab", "comum", MensagemR3e),
            ("ABCDEFGHIJK1", "regras", MensagemR2),
            ("abc123x", "curta", "Use pelo menos 10 caracteres."),
            ("1234567890", "comum", "Essa senha está entre as mais usadas."),
            ("8429173650", "comum", "Use letras, não só números e símbolos."),
            (email, "comum", "A senha não pode ser igual ao seu e-mail."),
            ("ARALU2026!", "comum", MensagemR3d),
        };

        foreach (var (senha, motivo, mensagem) in casos)
        {
            var resposta = await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha, confirmacao = senha, aceiteTermos = true });
            var texto = await resposta.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            using var corpo = JsonDocument.Parse(texto);
            Assert.Equal(motivo, corpo.RootElement.GetProperty("motivo").GetString());
            Assert.Equal(mensagem, corpo.RootElement.GetProperty("message").GetString());
            NaoRepete(texto, senha, mensagem);
        }

        // Nenhuma dessas tentativas criou conta: o mesmo e-mail ainda cadastra com uma senha boa.
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true })).StatusCode);
        Assert.DoesNotContain(_banco.Fabrica.Logs.Linhas, linha => linha.Contains("aralu2026", StringComparison.OrdinalIgnoreCase) || linha.Contains("ABCDEFGHIJK1", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Redefinir_senha_devolve_as_mesmas_mensagens_do_cadastro()
    {
        var email = Unico();
        var cliente = _banco.Fabrica.CreateClient();
        await CadastrarEConfirmar(cliente, email);
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/esqueci-senha", new { email })).StatusCode);
        var link = LinkDoEmail(email, "redefinicao");

        // Critério 7: a mesma senha dá o mesmo texto; as recusas não consomem o link.
        foreach (var (senha, mensagem) in new[] { ("aralu2026!", MensagemR3d), ("12345678ab", MensagemR3e), ("ABCDEFGHIJK1", MensagemR2), (email, "A senha não pode ser igual ao seu e-mail.") })
        {
            var resposta = await cliente.PostAsJsonAsync("/api/v1/conta/redefinir-senha", new { usuarioId = link.UsuarioId, token = link.Token, senha, confirmacao = senha });
            var texto = await resposta.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Contains(mensagem, texto, StringComparison.Ordinal);
            NaoRepete(texto, senha, mensagem);
        }

        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/redefinir-senha", new { usuarioId = link.UsuarioId, token = link.Token, senha = "nova-senha-de-junho", confirmacao = "nova-senha-de-junho" })).StatusCode);
    }

    [Fact]
    public async Task Convite_e_troca_de_senha_devolvem_as_mesmas_mensagens()
    {
        var dono = await EntrarComoDono();
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        await ConvidarAsync(dono, email);
        var link = LinkDoEmail(email, "texto");
        var anonimo = _banco.Fabrica.CreateClient();

        foreach (var (senha, motivo, mensagem) in new[] { ("aralu2026!", "comum", MensagemR3d), ("12345678ab", "comum", MensagemR3e), ("ABCDEFGHIJK1", "regras", MensagemR2), (email, "comum", "A senha não pode ser igual ao seu e-mail.") })
        {
            var resposta = await anonimo.PostAsJsonAsync("/api/v1/conta/aceitar-convite", new { usuarioId = link.UsuarioId, token = link.Token, senha, confirmacao = senha });
            var texto = await resposta.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Contains(mensagem, texto, StringComparison.Ordinal);
            // Card #117: o motivo vem preenchido como no cadastro e na redefinição.
            using (var corpo = JsonDocument.Parse(texto))
            {
                Assert.Equal(motivo, corpo.RootElement.GetProperty("motivo").GetString());
            }

            NaoRepete(texto, senha, mensagem);
        }

        Assert.Equal(HttpStatusCode.OK, (await anonimo.PostAsJsonAsync("/api/v1/conta/aceitar-convite", new { usuarioId = link.UsuarioId, token = link.Token, senha = Senha, confirmacao = Senha })).StatusCode);

        // Minha conta › Trocar senha (só o Membro): os mesmos textos.
        var assistente = _banco.Fabrica.CreateClient();
        var entrada = await assistente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha });
        Assert.Equal(HttpStatusCode.OK, entrada.StatusCode);
        var sessao = await entrada.Content.ReadFromJsonAsync<Sessao>();
        assistente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao!.Token);
        foreach (var (nova, motivo, mensagem) in new[] { ("aralu2026!", "comum", MensagemR3d), ("12345678ab", "comum", MensagemR3e), ("ABCDEFGHIJK1", "regras", MensagemR2), (email, "comum", "A senha não pode ser igual ao seu e-mail.") })
        {
            var resposta = await assistente.PostAsJsonAsync("/api/v1/minha-conta/senha", new { atual = Senha, nova });
            var texto = await resposta.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Contains(mensagem, texto, StringComparison.Ordinal);
            // Card #117: o motivo vem preenchido como no cadastro e na redefinição.
            using (var corpo = JsonDocument.Parse(texto))
            {
                Assert.Equal(motivo, corpo.RootElement.GetProperty("motivo").GetString());
            }

            NaoRepete(texto, nova, mensagem);
        }
    }

    [Fact]
    public async Task Verificar_redefinicao_devolve_o_email_sem_consumir_o_link_e_nao_revela_quem_tem_conta()
    {
        var email = Unico();
        var cliente = _banco.Fabrica.CreateClient();
        await CadastrarEConfirmar(cliente, email);
        await cliente.PostAsJsonAsync("/api/v1/conta/esqueci-senha", new { email });
        var link = LinkDoEmail(email, "redefinicao");
        const string url = "/api/v1/conta/redefinir-senha/verificar";

        // Sem login e sem a senha no corpo.
        var certo = await cliente.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = link.Token });
        using (var corpo = JsonDocument.Parse(await certo.Content.ReadAsStringAsync()))
        {
            Assert.Equal(HttpStatusCode.OK, certo.StatusCode);
            Assert.Equal(email, corpo.RootElement.GetProperty("email").GetString());
        }

        // Critério 9: token errado, usuário inexistente, sem token e sem usuário: a mesma resposta 400.
        var respostas = new[]
        {
            await cliente.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = "token-alterado" }),
            await cliente.PostAsJsonAsync(url, new { usuarioId = Guid.NewGuid().ToString(), token = link.Token }),
            await cliente.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = (string?)null }),
            await cliente.PostAsJsonAsync(url, new { usuarioId = (string?)null, token = link.Token }),
        };
        var textos = new List<string>();
        foreach (var resposta in respostas)
        {
            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            textos.Add(await resposta.Content.ReadAsStringAsync());
        }

        Assert.Single(textos.Distinct());
        Assert.Contains("O link é inválido ou expirou.", textos[0], StringComparison.Ordinal);
        Assert.DoesNotContain(email, textos[0], StringComparison.OrdinalIgnoreCase);

        // O link não foi consumido: depois de verificar, ainda redefine a senha.
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/redefinir-senha", new { usuarioId = link.UsuarioId, token = link.Token, senha = "nova-senha-de-junho", confirmacao = "nova-senha-de-junho" })).StatusCode);
        // Depois de usado, o link deixa de valer também no verificar.
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = link.Token })).StatusCode);
    }

    [Fact]
    public async Task Verificar_convite_devolve_o_email_e_convite_aceito_ou_errado_da_a_mesma_resposta()
    {
        var dono = await EntrarComoDono();
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        await ConvidarAsync(dono, email);
        var link = LinkDoEmail(email, "texto");
        var anonimo = _banco.Fabrica.CreateClient();
        const string url = "/api/v1/conta/aceitar-convite/verificar";

        var certo = await anonimo.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = link.Token });
        using (var corpo = JsonDocument.Parse(await certo.Content.ReadAsStringAsync()))
        {
            Assert.Equal(HttpStatusCode.OK, certo.StatusCode);
            Assert.Equal(email, corpo.RootElement.GetProperty("email").GetString());
        }

        var respostas = new[]
        {
            await anonimo.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = "token-alterado" }),
            await anonimo.PostAsJsonAsync(url, new { usuarioId = Guid.NewGuid().ToString(), token = link.Token }),
            await anonimo.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = (string?)null }),
        };
        var textos = new List<string>();
        foreach (var resposta in respostas)
        {
            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            textos.Add(await resposta.Content.ReadAsStringAsync());
        }

        Assert.Single(textos.Distinct());
        Assert.Contains("Este convite expirou. Peça um novo ao responsável pela conta.", textos[0], StringComparison.Ordinal);
        Assert.DoesNotContain(email, textos[0], StringComparison.OrdinalIgnoreCase);

        // Verificar não consome o convite; aceitar, sim, e então o verificar dá a mesma resposta de convite inválido.
        Assert.Equal(HttpStatusCode.OK, (await anonimo.PostAsJsonAsync("/api/v1/conta/aceitar-convite", new { usuarioId = link.UsuarioId, token = link.Token, senha = Senha, confirmacao = Senha })).StatusCode);
        var depois = await anonimo.PostAsJsonAsync(url, new { usuarioId = link.UsuarioId, token = link.Token });
        Assert.Equal(HttpStatusCode.BadRequest, depois.StatusCode);
        Assert.Equal(textos[0], await depois.Content.ReadAsStringAsync());

    }

    [Fact]
    public async Task Verificar_passa_pelo_limite_publico_por_ip_e_responde_429()
    {
        await using var fabrica = new FabricaApi(_banco.Conexao, _banco.Fabrica.Email, publicoPorMinuto: 3);
        var cliente = fabrica.CreateClient();
        var corpo = new { usuarioId = Guid.NewGuid().ToString(), token = "qualquer" };

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 8; i++)
        {
            statuses.Add((await cliente.PostAsJsonAsync("/api/v1/conta/redefinir-senha/verificar", corpo)).StatusCode);
        }

        Assert.Contains(HttpStatusCode.TooManyRequests, statuses);
        Assert.Equal(HttpStatusCode.BadRequest, statuses[0]);

        // As duas rotas dividem a mesma janela por IP.
        var convite = await cliente.PostAsJsonAsync("/api/v1/conta/aceitar-convite/verificar", corpo);
        Assert.Equal(HttpStatusCode.TooManyRequests, convite.StatusCode);
    }

    private async Task ConvidarAsync(HttpClient dono, string email)
    {
        var grupo = await Ler(await dono.PostAsJsonAsync("/api/v1/grupos-acesso", new
        {
            nome = $"Grupo {Guid.NewGuid():N}"[..20],
            veTodosEventos = true,
            permissoes = Modulos.Select(modulo => new { modulo, ver = true, editar = true, excluir = true }).ToArray(),
        }));
        await Ler(await dono.PostAsJsonAsync("/api/v1/equipe", new
        {
            nome = "Ana Assistente",
            email,
            tipo = "Membro",
            grupoId = grupo.GetProperty("id").GetGuid(),
        }));
    }

    private async Task<HttpClient> EntrarComoDono()
    {
        var email = Unico();
        var cliente = _banco.Fabrica.CreateClient();
        await CadastrarEConfirmar(cliente, email);
        var entrada = await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha });
        var sessao = await entrada.Content.ReadFromJsonAsync<Sessao>();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao!.Token);
        return cliente;
    }

    private async Task CadastrarEConfirmar(HttpClient cliente, string email)
    {
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true })).StatusCode);
        var link = LinkDoEmail(email, "confirmacao");
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/confirmar-email", new { usuarioId = link.UsuarioId, token = link.Token })).StatusCode);
    }

    private (string UsuarioId, string Token) LinkDoEmail(string endereco, string tipo)
    {
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == endereco && item.Tipo == tipo);
        var link = mensagem.Corpo[mensagem.Corpo.IndexOf("http", StringComparison.Ordinal)..].Trim();
        var query = QueryHelpers.ParseQuery(new Uri(link).Query);
        return (query["usuarioId"].ToString(), query["token"].ToString());
    }

    /// <summary>A resposta não traz a senha; a única exceção é o exemplo fixo da própria mensagem (R3e cita 12345678ab).</summary>
    private static void NaoRepete(string texto, string senha, string mensagem)
    {
        using var documento = JsonDocument.Parse(texto);
        foreach (var campo in documento.RootElement.EnumerateObject())
        {
            var valor = campo.Value.ValueKind == JsonValueKind.String ? campo.Value.GetString()! : campo.Value.ToString();
            if (campo.Name.Equals("message", StringComparison.OrdinalIgnoreCase))
            {
                valor = valor.Replace(mensagem, "", StringComparison.Ordinal);
            }

            Assert.DoesNotContain(senha, valor, StringComparison.OrdinalIgnoreCase);
        }
    }

    private static string Unico() => $"pessoa-{Guid.NewGuid():N}@aralu.test";

    private static async Task<JsonElement> Ler(HttpResponseMessage resposta)
    {
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.True(resposta.IsSuccessStatusCode, texto);
        using var documento = JsonDocument.Parse(texto);
        return documento.RootElement.Clone();
    }

    private sealed record Sessao(string Token, string Email, string[] Papeis);
}
