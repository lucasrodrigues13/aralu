using Project.Domain.Comum;
namespace Project.Domain.Funil;

public enum SituacaoContratoFunil
{
    EmAndamento = 0,
    Assinado = 1,
    Cancelado = 2,
}

public sealed class ContratoFunil : ITemConta
{
    public Guid Id { get; set; }

    public Guid ContaId { get; set; }

    public Guid OportunidadeId { get; set; }

    public string Conteudo { get; set; } = "";

    public SituacaoContratoFunil Situacao { get; set; }

    public DateTimeOffset CriadoEm { get; set; }

    /// <summary>Id do usuário que criou. Nulo nos itens antigos (SPEC-032 §18, passo 1).</summary>
    public string? CriadoPor { get; set; }

    public DateTimeOffset? EnviadoEm { get; set; }

    public DateTimeOffset? AssinadoEm { get; set; }

    public Guid? ModeloId { get; set; }

    /// <summary>
    /// Valor total digitado ao lançar a cobrança direto na Gestão Financeira (SPEC-071), sem orçamento aprovado.
    /// Nulo nos contratos do funil, que tiram o total do orçamento aprovado.
    /// </summary>
    public decimal? ValorLancado { get; set; }

    /// <summary>Logo e fundo copiados do modelo ao gerar o contrato (SPEC-056): o contrato guarda o próprio vínculo.</summary>
    public Guid? LogoArquivoId { get; set; }

    public Guid? FundoArquivoId { get; set; }

    /// <summary>Contrato gerado de modelo Word: o .docx já preenchido, no armazenamento de arquivos.</summary>
    public Guid? DocumentoArquivoId { get; set; }

    /// <summary>
    /// Cópia assinada por fora da Aralu (papel, gov.br ou outra ferramenta), anexada pelo organizador: JPG, PNG ou PDF.
    /// A Aralu só guarda o arquivo; não coleta nem valida a assinatura.
    /// </summary>
    public Guid? AssinadoArquivoId { get; set; }

    public string? AssinadoArquivoNome { get; set; }

    public string? AssinadoArquivoTipoConteudo { get; set; }

    /// <summary>Parcelas a receber do cliente, copiadas do orçamento aprovado ao gerar o contrato (SPEC-040).</summary>
    public List<Project.Domain.Dinheiro.ParcelaContrato> Parcelas { get; set; } = [];
}
