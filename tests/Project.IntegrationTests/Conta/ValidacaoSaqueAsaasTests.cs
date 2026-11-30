using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Project.Api.Conta;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Conta;

/// <summary>Validação de saque do Asaas: o app não faz saques pela API, então todo pedido é recusado.</summary>
[Collection(ColecaoApi.Nome)]
public sealed class ValidacaoSaqueAsaasTests
{
    private const string Rota = "/api/v1/webhooks/asaas/saque";
    private readonly BancoFixture _banco;

    public ValidacaoSaqueAsaasTests(BancoFixture banco) => _banco = banco;

    [Theory]
    [InlineData("""{"type":"TRANSFER","transfer":{"id":"0bed986c","value":22,"status":"PENDING"}}""")]
    [InlineData("""{"type":"PIX_QR_CODE","pixQrCode":{"id":"aa10c444","value":2}}""")]
    [InlineData("""{"type":"DESCONHECIDO"}""")]
    [InlineData("[1,2]")]
    [InlineData("isto não é json")]
    public async Task Com_o_token_certo_todo_saque_e_recusado(string corpo)
    {
        var resposta = await Enviar(corpo, AsaasDeTeste.TokenSaque);

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        var lida = await resposta.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("REFUSED", lida.GetProperty("status").GetString());
        Assert.Equal(AssinaturaEndpoints.MotivoSaqueRecusado, lida.GetProperty("refuseReason").GetString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("token-errado")]
    [InlineData(AsaasDeTeste.TokenWebhook)]
    public async Task Sem_o_token_de_saque_responde_401(string? token)
    {
        var resposta = await Enviar("""{"type":"TRANSFER","transfer":{"id":"x","value":1}}""", token);

        Assert.Equal(HttpStatusCode.Unauthorized, resposta.StatusCode);
    }

    private Task<HttpResponseMessage> Enviar(string corpo, string? token)
    {
        var http = _banco.Fabrica.CreateClient();
        if (token is not null)
        {
            http.DefaultRequestHeaders.Add(AssinaturaEndpoints.CabecalhoTokenAsaas, token);
        }

        return http.PostAsync(Rota, new StringContent(corpo, Encoding.UTF8, "application/json"));
    }
}
