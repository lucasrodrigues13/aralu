using System.Globalization;
using Project.Domain.Comum;

namespace Project.Domain.Assinaturas;

/// <summary>
/// Link de cadastro com condição especial, criado pelo Admin: um plano (ex.: "Parceiras", não público), dias de teste e
/// um desconto em % ou em R$ nos primeiros meses, com limite de cadastros e validade opcionais.
/// Quem se cadastra pelo link já nasce no plano, com o trial e o desconto aplicados. Não pertence a conta, como o <see cref="Plano"/>.
/// </summary>
public sealed class ConvitePromocional
{
    public const int MaxDiasDeTrial = 90;
    public const int MaxMesesDeDesconto = 24;

    public Guid Id { get; set; }

    /// <summary>Vai no link (/cadastro?convite=codigo). Minúsculo, letras, números e hífen.</summary>
    public string Codigo { get; set; } = "";

    public string Nome { get; set; } = "";

    /// <summary>Plano em que a conta nasce. Nulo = o plano padrão do momento do cadastro.</summary>
    public Guid? PlanoId { get; set; }

    public int DiasDeTrial { get; set; } = Assinatura.DiasDeTrial;

    /// <summary>Desconto em %. Nunca junto com <see cref="DescontoValor"/>; os dois nulos = só o trial.</summary>
    public decimal? DescontoPercentual { get; set; }

    /// <summary>Desconto em R$ sobre o valor do plano (ex.: 179 − 79 = 100).</summary>
    public decimal? DescontoValor { get; set; }

    /// <summary>Quantas mensalidades têm o desconto, contadas da 1ª cobrança (no fim do teste).</summary>
    public int? MesesDeDesconto { get; set; }

    /// <summary>Quantas contas podem usar o link. Nulo = sem limite.</summary>
    public int? LimiteDeUsos { get; set; }

    public int Usos { get; set; }

    /// <summary>Último dia em que o link aceita cadastro. Nulo = sem data.</summary>
    public DateOnly? ValidoAte { get; set; }

    public bool Ativo { get; set; } = true;

    public DateTimeOffset CriadoEm { get; set; }

    public DateTimeOffset AtualizadoEm { get; set; }

    public bool TemDesconto => (DescontoPercentual is > 0 || DescontoValor is > 0) && MesesDeDesconto is > 0;

    public bool Disponivel(DateOnly hoje) =>
        Ativo && (ValidoAte is null || hoje <= ValidoAte) && (LimiteDeUsos is null || Usos < LimiteDeUsos);

    /// <summary>Mensalidade durante o desconto, para mostrar no cadastro e no Admin.</summary>
    public decimal ValorComDesconto(decimal valorPlano) =>
        TemDesconto ? Assinatura.ValorCobrado(valorPlano, null, DescontoPercentual, null, default, DescontoValor) : valorPlano;

    /// <summary>
    /// Último dia do desconto: 15 dias depois da última cobrança com desconto. A 1ª cobrança é o último dia do trial
    /// (<see cref="Assinatura.PrimeiroVencimento"/>); a data no meio do ciclo cobre exatamente os meses, inclusive em
    /// meses curtos, e a cobrança seguinte já sai com o valor cheio.
    /// </summary>
    public static DateOnly FimDoDesconto(DateOnly primeiraCobranca, int meses) => primeiraCobranca.AddMonths(meses - 1).AddDays(15);

    /// <summary>Aplica o trial e o desconto do convite numa assinatura recém-criada no plano dele. Devolve o resumo para o histórico.</summary>
    public string Aplicar(Assinatura assinatura, decimal valorPlano)
    {
        assinatura.TrialTerminaEm = assinatura.TrialIniciaEm.AddDays(DiasDeTrial);
        assinatura.ConvitePromocionalId = Id;
        var resumo = $"Convite {Nome}: trial de {DiasDeTrial} dias";
        if (!TemDesconto)
        {
            return resumo + ".";
        }

        var primeiraCobranca = HorarioBrasil.Data(assinatura.TrialTerminaEm).AddDays(-1);
        assinatura.DescontoPercentual = DescontoValor is null ? DescontoPercentual : null;
        assinatura.DescontoValor = DescontoValor;
        assinatura.DescontoAte = FimDoDesconto(primeiraCobranca, MesesDeDesconto!.Value);
        assinatura.Valor = assinatura.ValorPara(valorPlano, primeiraCobranca);
        var pt = CultureInfo.GetCultureInfo("pt-BR");
        var meses = MesesDeDesconto == 1 ? "1 mês" : $"{MesesDeDesconto} meses";
        return $"{resumo} e desconto de {assinatura.DescricaoDesconto()} ({meses}, R$ {assinatura.Valor.ToString("N2", pt)}/mês).";
    }
}
