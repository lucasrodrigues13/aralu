using Project.Domain.Comum;

namespace Project.Domain.Assinaturas;

/// <summary>O que acontece ao cancelar (SPEC-070 §5.3).</summary>
public enum CasoCancelamento
{
    /// <summary>No teste, sem pagamento.</summary>
    TesteSemCobranca,

    /// <summary>No teste, com a 1ª cobrança paga antes do vencimento: estorna e o teste segue.</summary>
    TesteComEstorno,

    /// <summary>Dentro do prazo de arrependimento: estorna e bloqueia na hora.</summary>
    Estorno,

    /// <summary>Fora do prazo: só para a recorrência e usa até o fim do período pago.</summary>
    SemEstorno,

    /// <summary>Fatura vencida: sem estorno, conta bloqueada.</summary>
    EmAtraso,
}

/// <summary>
/// Prazo de arrependimento (CDC art. 49, SPEC-070 §5.1 e §5.2): 7 dias que começam no que for mais tarde entre o pagamento
/// confirmado e o vencimento da cobrança (pagar antes do vencimento não encurta o direito) e vão até as 23h59 de Brasília do 7º dia.
/// </summary>
public static class PrazoArrependimento
{
    public const int Dias = 7;

    public static DateOnly Inicio(DateTimeOffset pagaEm, DateOnly vencimento)
    {
        var pago = HorarioBrasil.Data(pagaEm);
        return pago > vencimento ? pago : vencimento;
    }

    /// <summary>Último dia em que o estorno ainda vale.</summary>
    public static DateOnly Fim(DateTimeOffset pagaEm, DateOnly vencimento) => Inicio(pagaEm, vencimento).AddDays(Dias);

    public static bool Dentro(DateTimeOffset pagaEm, DateOnly vencimento, DateTimeOffset agora) =>
        HorarioBrasil.Data(agora) <= Fim(pagaEm, vencimento);

    /// <summary>
    /// Caso do cancelamento. <paramref name="estornoDisponivel"/>: a cobrança de contratação está paga, dentro do prazo e ainda não foi
    /// marcada para estorno (o estorno vale uma vez por conta).
    /// </summary>
    public static CasoCancelamento Caso(Assinatura assinatura, DateTimeOffset agora, bool estornoDisponivel)
    {
        if (assinatura.Situacao == SituacaoAssinatura.EmAtraso)
        {
            return CasoCancelamento.EmAtraso;
        }

        if (estornoDisponivel)
        {
            return agora < assinatura.TrialTerminaEm ? CasoCancelamento.TesteComEstorno : CasoCancelamento.Estorno;
        }

        return assinatura.Situacao == SituacaoAssinatura.Trial ? CasoCancelamento.TesteSemCobranca : CasoCancelamento.SemEstorno;
    }
}

/// <summary>Situação do estorno de uma cobrança, calculada no servidor (SPEC-070 §7.4, §7.5 e A5).</summary>
public static class SituacaoEstorno
{
    public const string Concluido = "Concluido";
    public const string EmAndamento = "EmAndamento";
    public const string Pendente = "Pendente";
    public const string NaoConcluido = "NaoConcluido";

    public const int TentativasMaximas = 10;

    public static bool Estornada(CobrancaAssinatura cobranca) => cobranca.EstornadaEm is not null || cobranca.Status == "REFUNDED";

    /// <summary>Nulo quando a cobrança nunca foi marcada para estorno.</summary>
    public static string? De(CobrancaAssinatura cobranca)
    {
        if (cobranca.EstornoSolicitadoEm is null)
        {
            return null;
        }

        if (Estornada(cobranca))
        {
            return Concluido;
        }

        if (cobranca.Status.StartsWith("REFUND", StringComparison.Ordinal))
        {
            return EmAndamento;
        }

        return cobranca.EstornoTentativas >= TentativasMaximas ? NaoConcluido : Pendente;
    }
}
