namespace Project.Domain.Tarefas;

/// <summary>
/// Regra da SPEC-075 (card #90): com Cliente entre os responsáveis da tarefa, ou de algum item da checklist, a
/// visibilidade não pode ser "Só eu". Valem "Cliente" ou "Compartilhada". Hoje a visibilidade ainda não tem efeito
/// no link do cliente; a regra mantém os dados certos antes de o link mostrar tarefas.
/// </summary>
public static class VisibilidadeDaCliente
{
    public const string Mensagem = "Com Cliente entre os responsáveis da tarefa ou de um item, a visibilidade precisa ser Cliente ou Compartilhada.";

    /// <summary>Cliente é responsável da tarefa (<paramref name="responsaveis"/>) ou de algum item (<paramref name="itens"/>).</summary>
    public static bool ClienteResponsavel(IEnumerable<PapelResponsavel> responsaveis, IEnumerable<PapelResponsavel?> itens) =>
        responsaveis.Any(papel => papel == PapelResponsavel.Cliente) || itens.Any(papel => papel == PapelResponsavel.Cliente);

    /// <summary>Mensagem de erro quando a combinação é inválida; nulo quando vale.</summary>
    public static string? Erro(VisibilidadeTarefa visibilidade, bool clienteResponsavel) =>
        clienteResponsavel && visibilidade == VisibilidadeTarefa.SoEu ? Mensagem : null;

    /// <summary>
    /// Para quem não escolhe a visibilidade tarefa por tarefa (aplicar modelo, adicionar em massa): "Só eu" vira
    /// "Cliente" quando a cliente é responsável. As outras visibilidades ficam como estão.
    /// </summary>
    public static VisibilidadeTarefa Ajustar(VisibilidadeTarefa visibilidade, bool clienteResponsavel) =>
        clienteResponsavel && visibilidade == VisibilidadeTarefa.SoEu ? VisibilidadeTarefa.Cliente : visibilidade;
}
