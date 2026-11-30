using System.Net;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Comum;

/// <summary>
/// Observabilidade, passo 1: o /api/health que o monitor externo de uptime consulta confirma que a API alcança o banco.
/// </summary>
[Collection(ColecaoApi.Nome)]
public class HealthTests
{
    private readonly BancoFixture _banco;

    public HealthTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Health_responde_ok_quando_o_banco_responde()
    {
        using var cliente = _banco.Fabrica.CreateClient();

        var resposta = await cliente.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        Assert.Contains("\"ok\"", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }
}
