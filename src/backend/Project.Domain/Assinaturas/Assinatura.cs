using Project.Domain.Comum;

namespace Project.Domain.Assinaturas;

/// <summary>Estados da assinatura da conta (SPEC-062 §11).</summary>
public enum SituacaoAssinatura
{
    Trial,
    Ativa,
    EmAtraso,
    Cancelada,
    Expirada,
    Bloqueada,
}

public enum FormaPagamento
{
    Cartao,
    Pix,
}

/// <summary>Uma assinatura por conta (SPEC-062 parte B). Nasce em trial no cadastro.</summary>
public sealed class Assinatura : ITemConta
{
    public const int DiasDeTrial = 14;
    public const int DiasDeTolerancia = 5;

    public Guid Id { get; set; }

    public Guid ContaId { get; set; }

    public SituacaoAssinatura Situacao { get; set; } = SituacaoAssinatura.Trial;

    public DateTimeOffset TrialIniciaEm { get; set; }

    /// <summary>Fim do trial: 14 dias corridos depois do cadastro. O Admin pode estender.</summary>
    public DateTimeOffset TrialTerminaEm { get; set; }

    public Guid PlanoId { get; set; }

    public decimal? ValorPersonalizado { get; set; }

    /// <summary>Desconto em %. Nunca junto com <see cref="DescontoValor"/>.</summary>
    public decimal? DescontoPercentual { get; set; }

    /// <summary>Desconto em R$ sobre o valor do plano (ex.: 179 − 79 = 100). Nunca junto com <see cref="DescontoPercentual"/>.</summary>
    public decimal? DescontoValor { get; set; }

    /// <summary>Último vencimento com desconto (% ou R$). Nulo = sem data de fim.</summary>
    public DateOnly? DescontoAte { get; set; }

    public bool TemDesconto => DescontoPercentual is not null || DescontoValor is not null;

    public void RemoverDesconto()
    {
        DescontoPercentual = null;
        DescontoValor = null;
        DescontoAte = null;
    }

    /// <summary>Valor que o Asaas cobra hoje (plano, personalizado ou com desconto), gravado ao assinar ou ao o Admin mudar.</summary>
    public decimal Valor { get; set; }

    public string? AsaasCustomerId { get; set; }

    public string? AsaasSubscriptionId { get; set; }

    public FormaPagamento? FormaPagamento { get; set; }

    /// <summary>Vencimento da próxima cobrança; em atraso, o da cobrança vencida.</summary>
    public DateOnly? ProximoVencimento { get; set; }

    /// <summary>Último dia do período já pago.</summary>
    public DateOnly? PagoAte { get; set; }

    public DateTimeOffset? CanceladaEm { get; set; }

    /// <summary>Upgrade esperando pagamento (SPEC-065 §6.1): plano de destino e a cobrança avulsa no Asaas.</summary>
    public Guid? UpgradePlanoId { get; set; }

    public string? UpgradeCobrancaId { get; set; }

    public decimal? UpgradeValor { get; set; }

    public DateTimeOffset? UpgradePedidoEm { get; set; }

    /// <summary>Downgrade agendado (SPEC-065 §6.2): o plano menor vale a partir desta data (o próximo vencimento).</summary>
    public Guid? DowngradePlanoId { get; set; }

    public DateOnly? DowngradeEm { get; set; }

    /// <summary>
    /// 1ª cobrança mensal paga da conta, a única que dá direito ao estorno de arrependimento (SPEC-070, decisão do dono de 29/11).
    /// Gravada uma vez, no 1º pagamento confirmado, e nunca esvaziada: assinar de novo não abre outro prazo.
    /// </summary>
    public string? CobrancaContratacaoId { get; set; }

    /// <summary>Convite pelo qual a conta se cadastrou, se houver (trial e desconto aplicados no cadastro).</summary>
    public Guid? ConvitePromocionalId { get; set; }

    public bool TemTrocaPendente => UpgradePlanoId is not null || DowngradePlanoId is not null;

    public void DescartarTroca()
    {
        UpgradePlanoId = null;
        UpgradeCobrancaId = null;
        UpgradeValor = null;
        UpgradePedidoEm = null;
        DowngradePlanoId = null;
        DowngradeEm = null;
    }

    public DateTimeOffset CriadaEm { get; set; }

    public DateTimeOffset AtualizadaEm { get; set; }

    public static Assinatura NovoTrial(Guid contaId, Plano plano, DateTimeOffset agora) => new()
    {
        Id = Guid.NewGuid(),
        ContaId = contaId,
        Situacao = SituacaoAssinatura.Trial,
        TrialIniciaEm = agora,
        TrialTerminaEm = agora.AddDays(DiasDeTrial),
        PlanoId = plano.Id,
        Valor = plano.ValorMensal,
        CriadaEm = agora,
        AtualizadaEm = agora,
    };

    /// <summary>
    /// R7: liberada em trial dentro do prazo, ativa, em atraso até 5 dias depois do vencimento,
    /// ou cancelada até o fim do período pago. Fora disso, bloqueada para todos.
    /// A regra é calculada na hora: o bloqueio não espera o controle diário.
    /// </summary>
    public bool Liberada(DateTimeOffset agora) => Situacao switch
    {
        SituacaoAssinatura.Trial => agora < TrialTerminaEm,
        SituacaoAssinatura.Ativa => true,
        SituacaoAssinatura.EmAtraso => ProximoVencimento is DateOnly vencimento
            && HorarioBrasil.Data(agora) <= vencimento.AddDays(DiasDeTolerancia),
        SituacaoAssinatura.Cancelada => PagoAte is DateOnly pago && HorarioBrasil.Data(agora) <= pago,
        _ => false,
    };

    /// <summary>
    /// Valor da conta (R10): o personalizado, se houver; senão o do plano, com o desconto (% ou R$) enquanto valer.
    /// Arredondado em centavos (ex.: 30% de 179 = 125,30). O desconto em R$ nunca deixa o valor negativo.
    /// </summary>
    public static decimal ValorCobrado(decimal valorPlano, decimal? personalizado, decimal? descontoPercentual, DateOnly? descontoAte, DateOnly vencimento, decimal? descontoValor = null)
    {
        if (personalizado is decimal fixo)
        {
            return fixo;
        }

        if (descontoAte is DateOnly fim && vencimento > fim)
        {
            return valorPlano;
        }

        if (descontoValor is > 0)
        {
            return Math.Max(valorPlano - descontoValor.Value, 0m);
        }

        return descontoPercentual is > 0
            ? Math.Round(valorPlano * (1 - descontoPercentual.Value / 100m), 2, MidpointRounding.AwayFromZero)
            : valorPlano;
    }

    /// <summary>Valor desta conta num vencimento, com o personalizado e o desconto dela.</summary>
    public decimal ValorPara(decimal valorPlano, DateOnly vencimento) =>
        ValorCobrado(valorPlano, ValorPersonalizado, DescontoPercentual, DescontoAte, vencimento, DescontoValor);

    /// <summary>Resumo legível do desconto para o histórico: "30% até 31/03/2027" ou "R$ 79,00 sem data de fim".</summary>
    public string DescricaoDesconto()
    {
        var pt = System.Globalization.CultureInfo.GetCultureInfo("pt-BR");
        var quanto = DescontoValor is decimal valor ? $"R$ {valor.ToString("N2", pt)}" : $"{DescontoPercentual?.ToString("0.##", pt)}%";
        return DescontoAte is DateOnly fim ? $"{quanto} até {fim:dd/MM/yyyy}" : $"{quanto} sem data de fim";
    }

    /// <summary>
    /// Vencimento da primeira cobrança: assinando no trial, o último dia do trial (não perde os dias restantes, T3);
    /// depois do trial, ou com documento que já assinou (R2, T4), no dia.
    /// </summary>
    public DateOnly PrimeiroVencimento(DateTimeOffset agora, bool documentoJaUsado)
    {
        var hoje = HorarioBrasil.Data(agora);

        // Cancelou e volta dentro do período pago: a próxima cobrança é só no dia seguinte ao fim dele.
        if (Situacao == SituacaoAssinatura.Cancelada && PagoAte is DateOnly pago && pago >= hoje)
        {
            return pago.AddDays(1);
        }

        if (documentoJaUsado || Situacao != SituacaoAssinatura.Trial || agora >= TrialTerminaEm)
        {
            return hoje;
        }

        var ultimoDia = HorarioBrasil.Data(TrialTerminaEm).AddDays(-1);
        return ultimoDia > hoje ? ultimoDia : hoje;
    }

    /// <summary>
    /// Pró-rata do upgrade (SPEC-065 regras 1 a 5): o período atual vai de (PagoAte + 1 dia) − 1 mês até PagoAte,
    /// com os dias reais do ciclo; hoje conta como dia restante. Valor = (novo − atual) × restantes / ciclo, em centavos.
    /// </summary>
    public static ProRata CalcularProRata(decimal valorAtual, decimal valorNovo, DateOnly pagoAte, DateOnly hoje)
    {
        var inicio = pagoAte.AddDays(1).AddMonths(-1);
        var diasDoCiclo = pagoAte.DayNumber - inicio.DayNumber + 1;
        var restantes = Math.Clamp(pagoAte.DayNumber - hoje.DayNumber + 1, 0, diasDoCiclo);
        var credito = Math.Round(valorAtual * restantes / diasDoCiclo, 2, MidpointRounding.AwayFromZero);
        var valor = Math.Round(valorNovo * restantes / diasDoCiclo - valorAtual * restantes / diasDoCiclo, 2, MidpointRounding.AwayFromZero);
        return new ProRata(restantes, diasDoCiclo, credito, Math.Max(valor, 0m));
    }

    /// <summary>Dias de trial que faltam (0 fora do trial). O dia do cadastro conta como o 1º.</summary>
    public int DiasRestantesDeTrial(DateTimeOffset agora) =>
        Situacao == SituacaoAssinatura.Trial && agora < TrialTerminaEm
            ? (int)Math.Ceiling((TrialTerminaEm - agora).TotalDays)
            : 0;
}

/// <summary>Resultado do pró-rata: dias restantes, dias do ciclo, crédito do plano atual e valor a pagar agora.</summary>
public sealed record ProRata(int DiasRestantes, int DiasDoCiclo, decimal Credito, decimal Valor);
