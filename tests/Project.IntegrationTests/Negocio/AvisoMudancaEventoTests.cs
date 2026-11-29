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
