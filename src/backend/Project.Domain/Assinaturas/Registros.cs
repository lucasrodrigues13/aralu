using Project.Domain.Comum;

namespace Project.Domain.Assinaturas;

/// <summary>Fatura gerada pelo Asaas para a assinatura.</summary>
public sealed class CobrancaAssinatura : ITemConta
{
    public Guid Id { get; set; }

    public Guid ContaId { get; set; }

    public Guid AssinaturaId { get; set; }

    public string AsaasPaymentId { get; set; } = "";

    public decimal Valor { get; set; }

    public DateOnly Vencimento { get; set; }

    /// <summary>Status do Asaas (PENDING, CONFIRMED, RECEIVED, OVERDUE, REFUNDED...).</summary>
    public string Status { get; set; } = "";

    public FormaPagamento? FormaPagamento { get; set; }

    public DateTimeOffset? PagaEm { get; set; }

    public string? LinkFatura { get; set; }

    public DateTimeOffset CriadaEm { get; set; }

    /// <summary>Mensal (a da recorrência) ou Upgrade (avulsa da troca de plano, SPEC-065).</summary>
    public string Origem { get; set; } = OrigemCobranca.Mensal;

    /// <summary>Quando o cancelamento com estorno marcou esta cobrança para estornar (SPEC-070 §5.4). A marca vale uma vez só.</summary>
    public DateTimeOffset? EstornoSolicitadoEm { get; set; }

    /// <summary>Quando o Asaas confirmou o estorno (status REFUNDED).</summary>
    public DateTimeOffset? EstornadaEm { get; set; }

    /// <summary>Tentativas de estorno que falharam. O job para na 10ª (SPEC-070 §5.6).</summary>
    public int EstornoTentativas { get; set; }

    /// <summary>Só a mensagem do Asaas na última falha, sem dado pessoal.</summary>
    public string? EstornoErro { get; set; }
}

public static class OrigemCobranca
{
    public const string Mensal = "Mensal";
    public const string Upgrade = "Upgrade";
}

/// <summary>Aviso bruto do Asaas. O id do evento é único: o mesmo aviso não é processado duas vezes (T16).</summary>
public sealed class EventoWebhookAsaas
{
    public Guid Id { get; set; }

    public string AsaasEventId { get; set; } = "";

    public string Tipo { get; set; } = "";

    public string Payload { get; set; } = "{}";

    public DateTimeOffset RecebidoEm { get; set; }

    public DateTimeOffset? ProcessadoEm { get; set; }

    public int Tentativas { get; set; }

    public string? Erro { get; set; }
}

/// <summary>CPF/CNPJ que já assinou: impede um segundo trial (R2). Guarda só o hash do documento.</summary>
public sealed class DocumentoTrial : ITemConta
{
    public Guid Id { get; set; }

    public Guid ContaId { get; set; }

    public string DocumentoHash { get; set; } = "";

    public DateTimeOffset UsadoEm { get; set; }
}

/// <summary>Histórico das mudanças feitas pelo Admin: plano, valor, desconto, trial (R13, T22).</summary>
public sealed class AlteracaoAssinatura : ITemConta
{
    public Guid Id { get; set; }

    public Guid ContaId { get; set; }

    public Guid AssinaturaId { get; set; }

    /// <summary>O que mudou: Plano, Valor, Desconto ou Trial.</summary>
    public string Tipo { get; set; } = "";

    public Guid? PlanoAnteriorId { get; set; }

    public Guid? PlanoNovoId { get; set; }

    public decimal? ValorAnterior { get; set; }

    public decimal? ValorNovo { get; set; }

    /// <summary>Resumo legível do antes e depois (desconto, datas do trial).</summary>
    public string? Detalhe { get; set; }

    public string Motivo { get; set; } = "";

    public string FeitoPorUsuarioId { get; set; } = "";

    public DateTimeOffset FeitoEm { get; set; }
}

/// <summary>
/// E-mail de assinatura já enviado (trial acabando, atraso, fim do desconto, pagamento confirmado).
/// Tipo + Referência são únicos por conta: o controle diário pode rodar várias vezes sem repetir o aviso.
/// </summary>
public sealed class AvisoAssinatura : ITemConta
{
    public Guid Id { get; set; }

    public Guid ContaId { get; set; }

    /// <summary>Ex.: Trial11, Trial13, Trial14, Atraso1, Atraso4, DescontoAcabando, PagamentoConfirmado.</summary>
    public string Tipo { get; set; } = "";

    /// <summary>Data de referência do aviso (fim do trial, vencimento, fim do desconto), para repetir só num ciclo novo.</summary>
    public DateOnly Referencia { get; set; }

    public DateTimeOffset EnviadoEm { get; set; }
}
