namespace Project.Application.Arquivos;

public sealed record ArquivoGuardado(Guid Id, string NomeOriginal, string TipoConteudo);

public sealed record ArquivoAberto(string NomeOriginal, string TipoConteudo, Stream Conteudo) : IDisposable
{
    public void Dispose() => Conteudo.Dispose();
}

public interface IArmazenamentoArquivo
{
    Task<Comum.Resultado<ArquivoGuardado>> GuardarImagemAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        CancellationToken ct);

    /// <summary>Comprovante ou documento: JPG, JPEG, PNG ou PDF até 5 MB; imagens são reduzidas (SPEC-029 §6.6).</summary>
    Task<Comum.Resultado<ArquivoGuardado>> GuardarDocumentoAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        CancellationToken ct);

    /// <summary>Modelo de contrato em Word: somente .docx, até 10 MB.</summary>
    Task<Comum.Resultado<ArquivoGuardado>> GuardarWordAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        CancellationToken ct);

    Task<ArquivoAberto?> AbrirAsync(Guid id, Guid contaId, CancellationToken ct);

    Task DescartarAsync(Guid id, CancellationToken ct);

    /// <summary>
    /// Abre um arquivo de outra conta, sem o filtro global por conta. Só o serviço de modelos globais (SPEC-084) chama,
    /// sempre com a conta vitrine e depois de conferir que o arquivo pertence a um modelo publicado.
    /// </summary>
    Task<ArquivoAberto?> AbrirDeOutraContaAsync(Guid id, Guid contaId, CancellationToken ct);

    /// <summary>
    /// Copia um arquivo de uma conta para outra (SPEC-084): duplica o arquivo no disco e põe o registro novo no contexto,
    /// <b>sem gravar</b>. Quem chama grava tudo junto, numa transação só. Nulo se o arquivo não existe na conta de origem.
    /// Se a gravação falhar, <see cref="DesfazerCopia"/> apaga o arquivo duplicado.
    /// </summary>
    Task<ArquivoGuardado?> CopiarParaContaAsync(Guid id, Guid contaOrigem, Guid contaDestino, CancellationToken ct);

    /// <summary>Apaga do disco e tira do contexto uma cópia de <see cref="CopiarParaContaAsync"/> que não chegou a ser gravada.</summary>
    void DesfazerCopia(Guid id);
}
