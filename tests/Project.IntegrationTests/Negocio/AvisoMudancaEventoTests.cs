using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>Card #83: o aviso de mudança de data, horário ou local só sai quando a organizadora confirma.</summary>
[Collection(ColecaoApi.Nome)]
public class AvisoMudancaEventoTests
{
    private const string Senha = "ceu-de-junho-42";
    private readonly BancoFixture _banco;

    public AvisoMudancaEventoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Previa_mostra_o_que_mudou_e_o_aviso_so_sai_quando_confirmado()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        await Ler(await dono.PutAsJsonAsync("/api/v1/perfil", new { nomeEmpresa = "Casa Norte" }));
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = "Ana",
            segundoNome = "Bruno",
            data = "2027-06-20",
            hora = "16:00:00",
            cerimonia = new { nome = "Igreja Matriz" },
            recepcao = new { nome = "Espaço Jardim" },
        }));
        var eventoId = evento.GetProperty("id").GetGuid();
        Assert.False(evento.TryGetProperty("notificarClientes", out _));

        var noiva = $"noiva-{Guid.NewGuid():N}@exemplo.com";
        var noivo = $"noivo-{Guid.NewGuid():N}@exemplo.com";
        await Vincular(dono, eventoId, "Ana", noiva);
        await Vincular(dono, eventoId, "Bruno", noivo);

        var previaUrl = $"/api/v1/eventos/{eventoId}/aviso-mudanca/previa";
        var avisoUrl = $"/api/v1/eventos/{eventoId}/aviso-mudanca";

        // Sem mudança de data, horário ou local, não há o que avisar.
        var igual = await Ler(await dono.PostAsJsonAsync(previaUrl, Pedido("2027-06-20", "16:00:00", "Espaço Jardim")));
        Assert.Empty(igual.GetProperty("mudancas").EnumerateArray());

        var previa = await Ler(await dono.PostAsJsonAsync(previaUrl, Pedido("2027-07-04", "17:30:00", "Espaço Jardim")));
        var mudancas = previa.GetProperty("mudancas").EnumerateArray().ToArray();
        Assert.Equal(["Data", "Horário"], mudancas.Select(item => item.GetProperty("campo").GetString()).ToArray());
        Assert.Equal("20/06/2027", mudancas[0].GetProperty("antes").GetString());
        Assert.Equal("04/07/2027", mudancas[0].GetProperty("depois").GetString());
        Assert.Equal(2, previa.GetProperty("destinatarios").GetArrayLength());
        Assert.Equal("Mudança no evento Ana & Bruno", previa.GetProperty("assunto").GetString());
        Assert.Contains("Casa Norte", previa.GetProperty("paragrafos")[0].GetString());

        // A prévia não grava; salvar não avisa ninguém.
        Assert.Equal("2027-06-20", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"))).GetProperty("data").GetString());
        await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", Pedido("2027-07-04", "17:30:00", "Espaço Jardim")));
        Assert.DoesNotContain(_banco.Fabrica.Email.Mensagens, item => item.Email == noiva || item.Email == noivo);

        // Outra conta não vê nem envia.
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync(previaUrl, Pedido("2027-07-04", "17:30:00", "Espaço Jardim"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync(avisoUrl, new { mudancas = previa.GetProperty("mudancas"), recado = "x" })).StatusCode);

        // Sem mudança ou com recado grande demais, recusa.
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync(avisoUrl, new { mudancas = Array.Empty<object>() })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync(avisoUrl, new { mudancas = previa.GetProperty("mudancas"), recado = new string('a', 1001) })).StatusCode);
        Assert.DoesNotContain(_banco.Fabrica.Email.Mensagens, item => item.Email == noiva || item.Email == noivo);

        var enviado = await Ler(await dono.PostAsJsonAsync(avisoUrl, new { mudancas = previa.GetProperty("mudancas"), recado = "O buffet já está avisado." }));
        Assert.Equal(2, enviado.GetProperty("enviados").GetInt32());
        Assert.Equal(0, enviado.GetProperty("falhas").GetInt32());
        foreach (var destino in new[] { noiva, noivo })
        {
            var mensagem = Assert.Single(_banco.Fabrica.Email.Mensagens, item => item.Email == destino);
            Assert.Equal("Mudança no evento Ana & Bruno", mensagem.Assunto);
            Assert.Contains("Data: 04/07/2027 (antes: 20/06/2027).", mensagem.Corpo);
            Assert.Contains("Horário: 17:30 (antes: 16:00).", mensagem.Corpo);
            Assert.Contains("O buffet já está avisado.", mensagem.Corpo);
        }
    }

    [Fact]
    public async Task Renomear_e_mudar_a_data_na_mesma_edicao_a_previa_e_o_email_saem_com_o_mesmo_assunto()
    {
        var dono = await Entrar();
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = "Ana",
            segundoNome = "Bruno",
            data = "2027-06-20",
            hora = "16:00:00",
            cerimonia = new { nome = "Igreja Matriz" },
            recepcao = new { nome = "Espaço Jardim" },
        }));
        var eventoId = evento.GetProperty("id").GetGuid();
        var email = $"noiva-{Guid.NewGuid():N}@exemplo.com";
        await Vincular(dono, eventoId, "Ana", email);
        var previaUrl = $"/api/v1/eventos/{eventoId}/aviso-mudanca/previa";

        // Nome com espaços nas pontas: a prévia usa o mesmo tratamento da gravação.
        var edicao = PedidoComNome("  Casamento Ana e Bruno 2027  ", "2027-07-04");
        var previa = await Ler(await dono.PostAsJsonAsync(previaUrl, edicao));
        Assert.Equal("Mudança no evento Casamento Ana e Bruno 2027", previa.GetProperty("assunto").GetString());
        Assert.Contains("Casamento Ana e Bruno 2027", previa.GetProperty("paragrafos")[0].GetString());
        Assert.DoesNotContain("Ana & Bruno", previa.GetProperty("titulo").GetString() + previa.GetProperty("paragrafos")[0].GetString());

        // A prévia não grava o nome: o evento continua com o antigo até salvar.
        Assert.Equal("Ana & Bruno", (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}"))).GetProperty("nome").GetString());

        // Sem nome no pedido, a prévia mantém o nome gravado.
        var semNome = await Ler(await dono.PostAsJsonAsync(previaUrl, PedidoComNome(null, "2027-07-04")));
        Assert.Equal("Mudança no evento Ana & Bruno", semNome.GetProperty("assunto").GetString());

        // Salva a edição e envia o aviso confirmado: o e-mail sai com o assunto da prévia.
        await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}", edicao));
        var enviado = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca", new { mudancas = previa.GetProperty("mudancas") }));
        Assert.Equal(1, enviado.GetProperty("enviados").GetInt32());
        var mensagem = Assert.Single(_banco.Fabrica.Email.Mensagens, item => item.Email == email && item.Assunto.StartsWith("Mudança no evento", StringComparison.Ordinal));
        Assert.Equal(previa.GetProperty("assunto").GetString(), mensagem.Assunto);
        Assert.Contains("Casamento Ana e Bruno 2027", mensagem.Corpo);
    }

    [Fact]
    public async Task Tipo_com_um_local_compara_o_local_principal_e_sem_cliente_com_email_nao_envia()
    {
        var dono = await Entrar();
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Aniversario",
            primeiroNome = "Helena",
            data = "2027-03-10",
            recepcao = new { nome = "Salão Azul" },
        }));
        var eventoId = evento.GetProperty("id").GetGuid();

        var previa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca/previa", new
        {
            primeiroNome = "Helena",
            data = "2027-03-10",
            recepcao = new { nome = "Salão Verde" },
        }));
        var mudanca = Assert.Single(previa.GetProperty("mudancas").EnumerateArray());
        Assert.Equal("Local", mudanca.GetProperty("campo").GetString());
        Assert.Equal("Salão Azul", mudanca.GetProperty("antes").GetString());
        Assert.Equal("Salão Verde", mudanca.GetProperty("depois").GetString());
        Assert.Empty(previa.GetProperty("destinatarios").EnumerateArray());

        var envio = await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca", new { mudancas = previa.GetProperty("mudancas") });
        Assert.Equal(HttpStatusCode.BadRequest, envio.StatusCode);
    }

    [Fact]
    public async Task Destinatario_recusado_nao_interrompe_o_envio_aos_outros()
    {
        var dono = await Entrar();
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = "Lia",
            segundoNome = "Caio",
            data = "2027-06-20",
            hora = "16:00:00",
            cerimonia = new { nome = "Igreja Matriz" },
            recepcao = new { nome = "Espaço Jardim" },
        }));
        var eventoId = evento.GetProperty("id").GetGuid();
        var recusado = $"recusado-{Guid.NewGuid():N}@exemplo.com";
        var aceito = $"aceito-{Guid.NewGuid():N}@exemplo.com";
        // O recusado vem primeiro: antes, a exceção dele interrompia o foreach e o aceito ficava sem o aviso.
        await Vincular(dono, eventoId, "Lia", recusado);
        await Vincular(dono, eventoId, "Caio", aceito);
        var previa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca/previa", Pedido("2027-07-04", "16:00:00", "Espaço Jardim", "Lia", "Caio")));
        var avisoUrl = $"/api/v1/eventos/{eventoId}/aviso-mudanca";

        _banco.Fabrica.Email.Recusados.Add(recusado);
        try
        {
            var resposta = await dono.PostAsJsonAsync(avisoUrl, new { mudancas = previa.GetProperty("mudancas") });
            var texto = await resposta.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var corpo = JsonDocument.Parse(texto);
            Assert.Equal(1, corpo.RootElement.GetProperty("enviados").GetInt32());
            Assert.Equal(1, corpo.RootElement.GetProperty("falhas").GetInt32());
            // Só números: nem o e-mail recusado nem o aceito voltam na resposta.
            Assert.DoesNotContain("exemplo.com", texto, StringComparison.Ordinal);
            Assert.Single(_banco.Fabrica.Email.Mensagens, item => item.Email == aceito);
            Assert.DoesNotContain(_banco.Fabrica.Email.Mensagens, item => item.Email == recusado);
            Assert.DoesNotContain(_banco.Fabrica.Logs.Linhas, linha => linha.Contains(recusado, StringComparison.Ordinal) || linha.Contains(aceito, StringComparison.Ordinal));
        }
        finally
        {
            _banco.Fabrica.Email.Recusados.Remove(recusado);
        }
    }

    [Fact]
    public async Task Quando_todos_os_destinatarios_falham_responde_400_sem_dado_pessoal()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var evento = await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = "Duda",
            segundoNome = "Enzo",
            data = "2027-06-20",
            cerimonia = new { nome = "Igreja Matriz" },
            recepcao = new { nome = "Espaço Jardim" },
        }));
        var eventoId = evento.GetProperty("id").GetGuid();
        var primeiro = $"recusado1-{Guid.NewGuid():N}@exemplo.com";
        var segundo = $"recusado2-{Guid.NewGuid():N}@exemplo.com";
        await Vincular(dono, eventoId, "Duda", primeiro);
        await Vincular(dono, eventoId, "Enzo", segundo);
        var previa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aviso-mudanca/previa", Pedido("2027-07-04", "16:00:00", "Espaço Jardim", "Duda", "Enzo")));
        var avisoUrl = $"/api/v1/eventos/{eventoId}/aviso-mudanca";

        _banco.Fabrica.Email.Recusados.Add(primeiro);
        _banco.Fabrica.Email.Recusados.Add(segundo);
        try
        {
            var resposta = await dono.PostAsJsonAsync(avisoUrl, new { mudancas = previa.GetProperty("mudancas") });
            var texto = await resposta.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Contains("Não foi possível enviar o aviso.", texto, StringComparison.Ordinal);
            Assert.DoesNotContain("exemplo.com", texto, StringComparison.Ordinal);
            Assert.DoesNotContain(_banco.Fabrica.Logs.Linhas, linha => linha.Contains(primeiro, StringComparison.Ordinal) || linha.Contains(segundo, StringComparison.Ordinal));

            // Outra conta continua recebendo 404, também com os envios recusados.
            Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync(avisoUrl, new { mudancas = previa.GetProperty("mudancas") })).StatusCode);
        }
        finally
        {
            _banco.Fabrica.Email.Recusados.Remove(primeiro);
            _banco.Fabrica.Email.Recusados.Remove(segundo);
        }
    }

    private static object Pedido(string data, string hora, string recepcao, string primeiroNome, string segundoNome) => new
    {
        primeiroNome,
        segundoNome,
        data,
        hora,
        cerimonia = new { nome = "Igreja Matriz" },
        recepcao = new { nome = recepcao },
    };

    private static object Pedido(string data, string hora, string recepcao) => new
    {
        nome = "Ana & Bruno",
        primeiroNome = "Ana",
        segundoNome = "Bruno",
        data,
        hora,
        cerimonia = new { nome = "Igreja Matriz" },
        recepcao = new { nome = recepcao },
    };

    private static object PedidoComNome(string? nome, string data) => new
    {
        nome,
        primeiroNome = "Ana",
        segundoNome = "Bruno",
        data,
        hora = "16:00:00",
        cerimonia = new { nome = "Igreja Matriz" },
        recepcao = new { nome = "Espaço Jardim" },
    };

    private static async Task Vincular(HttpClient dono, Guid eventoId, string nome, string email)
    {
        var cliente = await Ler(await dono.PostAsJsonAsync("/api/v1/clientes", new { nome, papel = "Noiva", email, ddi = "+55", celular = "11988887777" }));
        await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/clientes", new { clienteId = cliente.GetProperty("id").GetGuid() }));
    }

    private async Task<HttpClient> Entrar()
    {
        var email = $"pessoa-{Guid.NewGuid():N}@aralu.test";
        var cliente = _banco.Fabrica.CreateClient();
        var cadastro = await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true });
        Assert.Equal(HttpStatusCode.Created, cadastro.StatusCode);
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "confirmacao");
        var query = QueryHelpers.ParseQuery(new Uri(mensagem.Corpo).Query);
        var confirmacao = await cliente.PostAsJsonAsync("/api/v1/conta/confirmar-email", new { usuarioId = query["usuarioId"].ToString(), token = query["token"].ToString() });
        Assert.Equal(HttpStatusCode.OK, confirmacao.StatusCode);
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
