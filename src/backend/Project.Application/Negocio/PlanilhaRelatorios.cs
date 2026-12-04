namespace Project.Application.Negocio;

/// <summary>Planilhas .xlsx dos relatórios, com a identidade visual do aralu.</summary>
public interface IPlanilhaRelatorios
{
    /// <summary>Lista completa do relatório de tarefas (SPEC-082 §12.3), a mesma que a tela mostra.</summary>
    byte[] Tarefas(RelatorioTarefas relatorio);

    /// <summary>Relatórios do funil, um por aba.</summary>
    byte[] Funil(CatalogoRelatoriosFunil catalogo, DateOnly inicio, DateOnly fim, DateOnly emitidoEm);
}
