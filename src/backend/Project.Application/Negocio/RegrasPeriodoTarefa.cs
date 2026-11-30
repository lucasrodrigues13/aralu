using System.Linq.Expressions;
using Project.Domain.Tarefas;

namespace Project.Application.Negocio;

/// <summary>Período de tarefas da tela Hoje e da lista de Tarefas (SPEC-074 §5.1).</summary>
public enum PeriodoTarefa
{
    Hoje,
    ProximosSeteDias,
    Atrasadas,
}

/// <summary>
/// Regra única dos três períodos (SPEC-074 §5.2). "Hoje" é a data de Brasília (<see cref="Relogio.Hoje"/>).
/// Só entram tarefas não concluídas; o escopo (eventos em andamento e liberados) é de quem consulta.
/// <list type="bullet">
/// <item>Atrasadas: situação Atrasada (manual) ou prazo antes de hoje.</item>
/// <item>Hoje: prazo igual a hoje, e não atrasada.</item>
/// <item>Próximos 7 dias: prazo de hoje até hoje + 7, os dois dias incluídos, e não atrasada.</item>
/// </list>
/// Uma tarefa conta em Atrasadas ou nos outros, nunca nos dois; "Hoje" fica dentro de "Próximos 7 dias".
/// </summary>
public static class RegrasPeriodoTarefa
{
    public const int DiasDaJanela = 7;

    /// <summary>Último dia da janela "de hoje até daqui a 7 dias", usado por tarefas, pagamentos e cobranças da Hoje.</summary>
    public static DateOnly FimDaJanela(DateOnly hoje) => hoje.AddDays(DiasDaJanela);

    /// <summary>Valor da query <c>?periodo=</c>, sem diferenciar maiúsculas. Nulo quando não é um dos três.</summary>
    public static PeriodoTarefa? Ler(string? valor) => valor?.Trim().ToLowerInvariant() switch
    {
        "hoje" => PeriodoTarefa.Hoje,
        "7-dias" => PeriodoTarefa.ProximosSeteDias,
        "atrasadas" => PeriodoTarefa.Atrasadas,
        _ => null,
    };

    public static bool Atrasada(SituacaoTarefa situacao, DateOnly? prazo, DateOnly hoje) =>
        situacao != SituacaoTarefa.Concluida
        && (situacao == SituacaoTarefa.Atrasada || (prazo is DateOnly data && data < hoje));

    public static bool Pertence(SituacaoTarefa situacao, DateOnly? prazo, PeriodoTarefa periodo, DateOnly hoje)
    {
        if (situacao == SituacaoTarefa.Concluida)
        {
            return false;
        }

        var atrasada = Atrasada(situacao, prazo, hoje);
        return periodo switch
        {
            PeriodoTarefa.Atrasadas => atrasada,
            PeriodoTarefa.Hoje => !atrasada && prazo == hoje,
            PeriodoTarefa.ProximosSeteDias => !atrasada && prazo is DateOnly data && data >= hoje && data <= FimDaJanela(hoje),
            _ => false,
        };
    }

    /// <summary>
    /// A mesma regra de <see cref="Pertence"/> como filtro de consulta, para o banco devolver só as tarefas do período
    /// (a lista de Tarefas lê todas as da conta). Um teste confere que as duas formas dão o mesmo resultado.
    /// </summary>
    public static Expression<Func<Tarefa, bool>> Filtro(PeriodoTarefa periodo, DateOnly hoje)
    {
        var fim = FimDaJanela(hoje);
        return periodo switch
        {
            PeriodoTarefa.Atrasadas => tarefa => tarefa.Situacao != SituacaoTarefa.Concluida
                && (tarefa.Situacao == SituacaoTarefa.Atrasada || (tarefa.Prazo != null && tarefa.Prazo < hoje)),
            PeriodoTarefa.Hoje => tarefa => tarefa.Situacao != SituacaoTarefa.Concluida
                && tarefa.Situacao != SituacaoTarefa.Atrasada
                && tarefa.Prazo == hoje,
            PeriodoTarefa.ProximosSeteDias => tarefa => tarefa.Situacao != SituacaoTarefa.Concluida
                && tarefa.Situacao != SituacaoTarefa.Atrasada
                && tarefa.Prazo != null && tarefa.Prazo >= hoje && tarefa.Prazo <= fim,
            _ => tarefa => false,
        };
    }
}
