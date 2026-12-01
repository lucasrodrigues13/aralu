using Project.Domain.Assinaturas;

namespace Project.Tests.Assinaturas;

/// <summary>Convite promocional: trial estendido e desconto em % ou em R$ nas primeiras mensalidades.</summary>
public class ConvitePromocionalTests
{
    // Cadastro às 15h de 01/12 em Brasília (18h UTC): 30 dias de teste, último dia 30/12, que é a 1ª cobrança.
    private static readonly DateTimeOffset Agora = new(2026, 12, 1, 18, 0, 0, TimeSpan.Zero);

    private static Plano Parceiras => new() { Id = Guid.NewGuid(), ValorMensal = 179m };

    private static ConvitePromocional Convite(decimal? percentual = null, decimal? emReais = null, int? meses = 5) => new()
    {
        Id = Guid.NewGuid(),
        Codigo = "parceiras",
        Nome = "Parceiras fundadoras",
        DiasDeTrial = 30,
        DescontoPercentual = percentual,
        DescontoValor = emReais,
        MesesDeDesconto = meses,
        LimiteDeUsos = 5,
        Ativo = true,
    };

    private static List<decimal> SeisCobrancas(Assinatura assinatura) =>
        Enumerable.Range(0, 6).Select(mes => assinatura.ValorPara(179m, new DateOnly(2026, 12, 30).AddMonths(mes))).ToList();

    [Fact]
    public void Desconto_em_reais_vale_nas_5_primeiras_cobrancas()
    {
        var assinatura = Assinatura.NovoTrial(Guid.NewGuid(), Parceiras, Agora);
        var convite = Convite(emReais: 79m);

        var resumo = convite.Aplicar(assinatura, 179m);

        Assert.Equal(Agora.AddDays(30), assinatura.TrialTerminaEm);
        Assert.Equal(new DateOnly(2026, 12, 30), assinatura.PrimeiroVencimento(Agora, documentoJaUsado: false));
        Assert.Equal(79m, assinatura.DescontoValor);
        Assert.Null(assinatura.DescontoPercentual);
        Assert.Equal(new DateOnly(2027, 5, 15), assinatura.DescontoAte);
        Assert.Equal(100m, assinatura.Valor);
        Assert.Equal(convite.Id, assinatura.ConvitePromocionalId);
        Assert.Equal([100m, 100m, 100m, 100m, 100m, 179m], SeisCobrancas(assinatura));
        Assert.Contains("R$ 79,00", resumo);
        Assert.Contains("R$ 100,00/mês", resumo);
    }

    [Fact]
    public void Desconto_em_percentual_vale_nas_5_primeiras_cobrancas()
    {
        var assinatura = Assinatura.NovoTrial(Guid.NewGuid(), Parceiras, Agora);

        Convite(percentual: 30m).Aplicar(assinatura, 179m);

        Assert.Equal(30m, assinatura.DescontoPercentual);
        Assert.Null(assinatura.DescontoValor);
        Assert.Equal([125.30m, 125.30m, 125.30m, 125.30m, 125.30m, 179m], SeisCobrancas(assinatura));
    }

    [Fact]
    public void Valor_com_desconto_aparece_para_o_cadastro()
    {
        Assert.Equal(100m, Convite(emReais: 79m).ValorComDesconto(179m));
        Assert.Equal(125.30m, Convite(percentual: 30m).ValorComDesconto(179m));
        Assert.Equal(179m, Convite(meses: null).ValorComDesconto(179m));
    }

    [Fact]
    public void Fim_do_desconto_cobre_meses_curtos()
    {
        // 1ª cobrança em 31/01: a 2ª cai em 28/02 e a 3ª em 31/03 (AddMonths do Asaas e do .NET).
        var fim = ConvitePromocional.FimDoDesconto(new DateOnly(2027, 1, 31), 2);

        Assert.True(new DateOnly(2027, 2, 28) <= fim);
        Assert.True(new DateOnly(2027, 3, 31) > fim);
    }

    [Fact]
    public void Convite_so_com_trial_nao_mexe_no_valor()
    {
        var assinatura = Assinatura.NovoTrial(Guid.NewGuid(), Parceiras, Agora);

        Convite(meses: null).Aplicar(assinatura, 179m);

        Assert.Equal(Agora.AddDays(30), assinatura.TrialTerminaEm);
        Assert.False(assinatura.TemDesconto);
        Assert.Null(assinatura.DescontoAte);
        Assert.Equal(179m, assinatura.Valor);
    }

    [Fact]
    public void Disponivel_respeita_ativo_validade_e_limite()
    {
        var hoje = new DateOnly(2026, 12, 1);
        var convite = Convite();
        convite.LimiteDeUsos = 2;
        Assert.True(convite.Disponivel(hoje));

        convite.Usos = 2;
        Assert.False(convite.Disponivel(hoje));

        convite.Usos = 0;
        convite.ValidoAte = hoje;
        Assert.True(convite.Disponivel(hoje));
        Assert.False(convite.Disponivel(hoje.AddDays(1)));

        convite.ValidoAte = null;
        convite.Ativo = false;
        Assert.False(convite.Disponivel(hoje));
    }
}
