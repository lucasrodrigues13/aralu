using System.Net;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Comum;

/// <summary>
/// Card #83 (ressalva do qa): exceção não tratada não grava mensagem com dado pessoal. O ExceptionHandlerMiddleware do
/// ASP.NET registraria a exceção inteira (a mensagem do SMTP repete o e-mail do cliente); só o handler do Program.cs loga.
/// </summary>
[Collection(ColecaoApi.Nome)]
public class LogDeFalhaTests
{
    private readonly BancoFixture _banco;

    public LogDeFalhaTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Excecao_nao_tratada_com_e_mail_na_mensagem_loga_so_o_tipo_e_o_id_de_correlacao()
    {
        using var cliente = _banco.Fabrica.CreateClient();

        var resposta = await cliente.GetAsync(FalhaNaoTratadaDeTeste.Rota);

        Assert.Equal(HttpStatusCode.InternalServerError, resposta.StatusCode);
        Assert.DoesNotContain(FalhaNaoTratadaDeTeste.EmailDoCliente, await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        var entradas = _banco.Fabrica.Logs.Entradas.Where(item => item.Mensagem.Contains(FalhaNaoTratadaDeTeste.Rota, StringComparison.Ordinal)).ToArray();
        var proprio = Assert.Single(entradas);
        Assert.Equal("aralu", proprio.Categoria);
        Assert.Contains("Falha interna SmtpCommandException", proprio.Mensagem, StringComparison.Ordinal);
        Assert.False(string.IsNullOrWhiteSpace(proprio.Campos["IdCorrelacao"]));

        // Nada do framework, nem do handler, carrega a mensagem do servidor SMTP.
        Assert.DoesNotContain(_banco.Fabrica.Logs.Entradas, item => item.Categoria.Contains("ExceptionHandlerMiddleware", StringComparison.Ordinal));
        var tudo = string.Join('\n', _banco.Fabrica.Logs.Entradas.Select(item => item.Mensagem + " " + string.Join(" ", item.Campos.Values)));
        Assert.DoesNotContain(FalhaNaoTratadaDeTeste.EmailDoCliente, tudo, StringComparison.Ordinal);
        Assert.DoesNotContain("Recipient address rejected", tudo, StringComparison.Ordinal);
    }
}
