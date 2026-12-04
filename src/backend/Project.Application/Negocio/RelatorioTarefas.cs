using System.Globalization;
using Project.Domain.Comum;
using Project.Domain.Eventos;
using Project.Domain.Tarefas;

namespace Project.Application.Negocio;

/// <summary>Para quem é o relatório de tarefas (SPEC-082 §12.3).</summary>
public enum PublicoRelatorio
{
    Cliente,
    Interno,
}

/// <summary>Tarefa como aparece no relatório: responsáveis já em texto, checklist só em números.</summary>
public sealed record TarefaDoRelatorio(
    Guid Id,
    Guid EventoId,
    string Evento,
    string Titulo,
    string? Descricao,
    DateOnly? Prazo,
    SituacaoTarefa Situacao,
    bool Atrasada,
    PrioridadeTarefa Prioridade,
    string? Servico,
    IReadOnlyList<string> Responsaveis,
    int ChecklistFeitos,
    int ChecklistTotal,
    DateTimeOffset? ConcluidaEm,
    string? Etapa = null);

/// <summary>
/// Números do topo. <c>Total</c> e <c>Concluidas</c> são do evento inteiro (barra de progresso); os outros, do período.
/// </summary>
public sealed record ResumoRelatorioTarefas(int Total, int Concluidas, int ConcluidasNoPeriodo, int AFazerNoPeriodo, int Atrasadas, int ComCliente);

public sealed record EventoDoRelatorio(Guid Id, string Nome, DateOnly? Data, string? Local, int? DiasQueFaltam);

/// <summary>Cliente do evento no modal de envio. O e-mail não volta para a tela: o envio busca no servidor.</summary>
public sealed record ContatoDoRelatorio(Guid ClienteId, string Nome, bool TemEmail, string? WhatsApp);

public sealed record RelatorioTarefas(
    string? Assessoria,
    EventoDoRelatorio? Evento,
    PublicoRelatorio Publico,
    DateOnly? Inicio,
    DateOnly? Fim,
    DateOnly? ProximoFim,
    DateOnly EmitidoEm,
    ResumoRelatorioTarefas Resumo,
    IReadOnlyList<TarefaDoRelatorio> ComCliente,
    IReadOnlyList<TarefaDoRelatorio> Concluidas,
    IReadOnlyList<TarefaDoRelatorio> Proximas,
    IReadOnlyList<TarefaDoRelatorio> Atrasadas,
    IReadOnlyList<TarefaDoRelatorio> Todas,
    IReadOnlyList<ContatoDoRelatorio> Contatos);

/// <summary>Envio do relatório por e-mail aos clientes do evento escolhidos no modal (SPEC-082 §12.4).</summary>
public sealed record EnviarRelatorioTarefas(
    Guid? EventoId,
    DateOnly? Inicio,
    DateOnly? Fim,
    IReadOnlyList<Guid>? Clientes,
    bool IncluirAtrasadas = true,
    bool IncluirDescricao = false,
    bool IncluirLista = false,
    string? Recado = null);

public sealed record RelatorioTarefasEnviado(int Enviados, int Falhas = 0);

/// <summary>
/// Montagem do relatório de tarefas (SPEC-082 §12.3), sem acesso a dados: recebe as tarefas já carregadas e devolve os
/// blocos. A regra de visibilidade fica aqui, no servidor, para a tela, o e-mail e o link do cliente (fase 3) usarem a
/// mesma montagem.
/// </summary>
public static class MontagemRelatorioTarefas
{
    public const string EquipeDaAssessoria = "Equipe da assessoria";
    public const string Cliente = "Cliente";
    public const int MaximoRecado = 1000;

    private static readonly CultureInfo Pt = CultureInfo.GetCultureInfo("pt-BR");

    public static RelatorioTarefas Montar(
        IReadOnlyList<Tarefa> tarefas,
        IReadOnlyDictionary<Guid, string> eventos,
        IReadOnlyDictionary<Guid, string> servicos,
        IReadOnlyDictionary<string, string> nomes,
        Guid contaId,
        PublicoRelatorio publico,
        DateOnly? inicio,
        DateOnly? fim,
        DateOnly hoje,
        string? assessoria = null,
        EventoDoRelatorio? evento = null,
        IReadOnlyList<ContatoDoRelatorio>? contatos = null,
        IReadOnlyDictionary<Guid, string>? etapas = null)
    {
        var consideradas = tarefas
            .Where(tarefa => publico == PublicoRelatorio.Interno || VisivelParaCliente(tarefa.Visibilidade))
            .ToArray();
        var proximoFim = ProximoFim(inicio, fim);

        bool NoPeriodo(DateOnly? data) => inicio is not DateOnly de || fim is not DateOnly ate
            ? true
            : data is DateOnly dia && dia >= de && dia <= ate;
        bool Aberta(Tarefa tarefa) => tarefa.Situacao != SituacaoTarefa.Concluida;
        bool Atrasada(Tarefa tarefa) => RegrasPeriodoTarefa.Atrasada(tarefa.Situacao, tarefa.Prazo, hoje);

        var comCliente = consideradas.Where(tarefa => Aberta(tarefa) && ClienteResponsavel(tarefa)).ToArray();
        var semCliente = consideradas.Where(tarefa => Aberta(tarefa) && !ClienteResponsavel(tarefa)).ToArray();
        var concluidas = consideradas
            .Where(tarefa => !Aberta(tarefa)
                && (inicio is null || (tarefa.ConcluidaEm is DateTimeOffset quando && NoPeriodo(HorarioBrasil.Data(quando)))))
            .OrderByDescending(tarefa => tarefa.ConcluidaEm)
            .ThenBy(tarefa => tarefa.Titulo, StringComparer.CurrentCultureIgnoreCase)
            .ToArray();
        var proximas = semCliente
            .Where(tarefa => !Atrasada(tarefa)
                && tarefa.Prazo is DateOnly prazo
                && prazo >= hoje
                && (proximoFim is not DateOnly limite || prazo <= limite))
            .ToArray();
        var atrasadas = semCliente.Where(Atrasada).ToArray();
        var todas = consideradas.Where(tarefa => inicio is null || NoPeriodo(tarefa.Prazo)).ToArray();

        TarefaDoRelatorio Ler(Tarefa tarefa) => new(
            tarefa.Id,
            tarefa.EventoId,
            eventos.TryGetValue(tarefa.EventoId, out var nomeEvento) ? nomeEvento : "",
            tarefa.Titulo,
            tarefa.Descricao,
            tarefa.Prazo,
            tarefa.Situacao,
            Atrasada(tarefa),
            tarefa.Prioridade,
            tarefa.ServicoEventoId is Guid servico && servicos.TryGetValue(servico, out var nomeServico) ? nomeServico : null,
            Responsaveis(tarefa, publico, nomes, contaId),
            tarefa.Checklist.Count(item => !item.Cancelado && item.Feito),
            tarefa.Checklist.Count(item => !item.Cancelado),
            tarefa.ConcluidaEm,
            tarefa.EtapaEventoId is Guid etapa && etapas is not null && etapas.TryGetValue(etapa, out var nomeEtapa) ? nomeEtapa : null);

        IReadOnlyList<TarefaDoRelatorio> PorPrazo(IEnumerable<Tarefa> lista) => lista
            .OrderBy(tarefa => tarefa.Prazo is null)
            .ThenBy(tarefa => tarefa.Prazo)
            .ThenBy(tarefa => tarefa.Titulo, StringComparer.CurrentCultureIgnoreCase)
            .Select(Ler)
            .ToArray();

        var resumo = new ResumoRelatorioTarefas(
            consideradas.Length,
            consideradas.Count(tarefa => !Aberta(tarefa)),
            concluidas.Length,
            consideradas.Count(tarefa => Aberta(tarefa) && (inicio is null || NoPeriodo(tarefa.Prazo))),
            consideradas.Count(Atrasada),
            comCliente.Length);

        return new RelatorioTarefas(
            Texto.Limpo(assessoria),
            evento,
            publico,
            inicio,
            fim,
            proximoFim,
            hoje,
            resumo,
            PorPrazo(comCliente),
            concluidas.Select(Ler).ToArray(),
            PorPrazo(proximas),
            PorPrazo(atrasadas),
            PorPrazo(todas),
            contatos ?? []);
    }

    public static bool VisivelParaCliente(VisibilidadeTarefa visibilidade) =>
        visibilidade is VisibilidadeTarefa.Cliente or VisibilidadeTarefa.Compartilhada;

    /// <summary>Cliente entre os responsáveis da tarefa ou de algum item ainda aberto da checklist.</summary>
    public static bool ClienteResponsavel(Tarefa tarefa) =>
        tarefa.Responsaveis.Any(responsavel => responsavel.Papel == PapelResponsavel.Cliente)
        || tarefa.Checklist.Any(item => !item.Feito && !item.Cancelado && item.ResponsavelPapel == PapelResponsavel.Cliente);

    /// <summary>Fim do período seguinte, do mesmo tamanho do escolhido; nulo sem período.</summary>
    public static DateOnly? ProximoFim(DateOnly? inicio, DateOnly? fim) =>
        inicio is DateOnly de && fim is DateOnly ate ? ate.AddDays(ate.DayNumber - de.DayNumber + 1) : null;

    /// <summary>
    /// Para a cliente, só o papel (P3): "Equipe da assessoria" ou "Cliente". No uso interno, o nome da dona e das
    /// assistentes; papel sem pessoa ("todas as assistentes", "Equipe") pelo papel.
    /// </summary>
    public static IReadOnlyList<string> Responsaveis(Tarefa tarefa, PublicoRelatorio publico, IReadOnlyDictionary<string, string> nomes, Guid contaId)
    {
        var rotulos = tarefa.Responsaveis.Select(responsavel => publico == PublicoRelatorio.Cliente
            ? responsavel.Papel == PapelResponsavel.Cliente ? Cliente : EquipeDaAssessoria
            : responsavel.Papel switch
            {
                PapelResponsavel.Cliente => Cliente,
                PapelResponsavel.Equipe => "Equipe",
                PapelResponsavel.Organizer => nomes.TryGetValue(contaId.ToString(), out var dona) ? dona : "Dona da conta",
                _ => responsavel.ReferenciaId is { } id && nomes.TryGetValue(id, out var nome) ? nome : "Assistentes",
            });
        return rotulos.Distinct().ToArray();
    }

    /// <summary>"Espaço Jardim, Campinas/SP"; nulo quando o evento ainda não tem local.</summary>
    public static string? LocalDoEvento(Evento evento)
    {
        var local = AvisoMudancaEvento.Local(AvisoMudancaEvento.Principal(evento.Cerimonia ?? new LocalEvento(), evento.Recepcao ?? new LocalEvento()));
        return local == AvisoMudancaEvento.ADefinir ? null : local;
    }

    /// <summary>Número do WhatsApp em dígitos (DDI + celular), ou nulo sem celular.</summary>
    public static string? WhatsApp(string? ddi, string? celular)
    {
        var numero = new string((celular ?? "").Where(char.IsAsciiDigit).ToArray());
        if (numero.Length < 8)
        {
            return null;
        }

        var codigo = new string((ddi ?? "").Where(char.IsAsciiDigit).ToArray());
        return (codigo.Length == 0 ? "55" : codigo) + numero;
    }

    /// <summary>"Semana de 01/12 a 07/12/2026", "Dezembro de 2026" ou "Evento inteiro".</summary>
    public static string Periodo(DateOnly? inicio, DateOnly? fim)
    {
        if (inicio is not DateOnly de || fim is not DateOnly ate)
        {
            return "Evento inteiro";
        }

        if (de.Day == 1 && ate == de.AddMonths(1).AddDays(-1))
        {
            var mes = de.ToString("MMMM 'de' yyyy", Pt);
            return char.ToUpper(mes[0], Pt) + mes[1..];
        }

        var prefixo = ate.DayNumber - de.DayNumber == 6 && de.DayOfWeek == DayOfWeek.Monday ? "Semana de" : "De";
        return de.Year == ate.Year
            ? $"{prefixo} {de.ToString("dd/MM", Pt)} a {ate.ToString("dd/MM/yyyy", Pt)}"
            : $"{prefixo} {de.ToString("dd/MM/yyyy", Pt)} a {ate.ToString("dd/MM/yyyy", Pt)}";
    }

    public static string? Validar(EnviarRelatorioTarefas pedido)
    {
        if (pedido.EventoId is null)
        {
            return "Escolha o evento.";
        }

        if ((pedido.Inicio is null) != (pedido.Fim is null))
        {
            return "Informe o início e o fim do período.";
        }

        if (pedido.Inicio is DateOnly de && pedido.Fim is DateOnly ate && ate < de)
        {
            return "O fim não pode ser anterior ao início.";
        }

        if (pedido.Clientes is not { Count: > 0 })
        {
            return "Escolha quem recebe o e-mail.";
        }

        return (pedido.Recado ?? "").Length > MaximoRecado ? $"O recado pode ter até {MaximoRecado} caracteres." : null;
    }

    /// <summary>
    /// E-mail do relatório para a cliente: os blocos em parágrafos de texto puro (o modelo do e-mail escapa o HTML),
    /// na ordem da tela. Sai em nome da assessoria, sem a linha de suporte da Aralu.
    /// </summary>
    public static EmailConteudo Email(RelatorioTarefas relatorio, EnviarRelatorioTarefas opcoes)
    {
        var nomeEvento = relatorio.Evento?.Nome ?? "";
        var quem = relatorio.Assessoria;
        var periodo = Periodo(relatorio.Inicio, relatorio.Fim);
        var resumo = relatorio.Resumo;
        var percentual = resumo.Total == 0 ? 0 : (int)Math.Round(100.0 * resumo.Concluidas / resumo.Total);

        var paragrafos = new List<string>
        {
            quem is null
                ? $"Este é o andamento do planejamento do evento {nomeEvento} ({PrimeiraMinuscula(periodo)})."
                : $"{quem} enviou o andamento do planejamento do evento {nomeEvento} ({PrimeiraMinuscula(periodo)}).",
        };
        if (Texto.Limpo(opcoes.Recado) is { } recado)
        {
            paragrafos.Add(recado);
        }

        var faltam = relatorio.Evento?.DiasQueFaltam is int dias && dias >= 0
            ? dias == 0 ? " O evento é hoje." : $" Faltam {dias} {(dias == 1 ? "dia" : "dias")} para o evento."
            : "";
        paragrafos.Add($"Progresso: {resumo.Concluidas} de {resumo.Total} tarefas concluídas ({percentual}%).{faltam}");

        void Bloco(string titulo, IReadOnlyList<TarefaDoRelatorio> itens, Func<TarefaDoRelatorio, string> linha)
        {
            if (itens.Count == 0)
            {
                return;
            }

            paragrafos.Add($"{titulo} ({itens.Count})");
            paragrafos.AddRange(itens.Select(item =>
            {
                var texto = "• " + linha(item);
                return opcoes.IncluirDescricao && Texto.Limpo(item.Descricao) is { } descricao ? $"{texto}\n{descricao}" : texto;
            }));
        }

        Bloco("Precisamos de você", relatorio.ComCliente, item => item.Titulo + Prazo(item));
        Bloco(relatorio.Inicio is null ? "Concluídas" : "Feito no período", relatorio.Concluidas, item => item.Titulo);
        Bloco("Próximos passos", relatorio.Proximas, item => item.Titulo + Prazo(item));
        if (opcoes.IncluirAtrasadas)
        {
            Bloco("Em atraso", relatorio.Atrasadas, item => item.Titulo + Prazo(item));
        }

        if (opcoes.IncluirLista)
        {
            Bloco("Todas as tarefas do período", relatorio.Todas, item => $"{item.Titulo}{Prazo(item)} · {NomeDaSituacao(item)}");
        }

        return new EmailConteudo(
            $"Andamento do evento {nomeEvento}",
            resumo.ComCliente > 0
                ? $"{resumo.ComCliente} {(resumo.ComCliente == 1 ? "tarefa precisa" : "tarefas precisam")} de você. {periodo}."
                : $"{resumo.Concluidas} de {resumo.Total} tarefas concluídas. {periodo}.",
            "Andamento do planejamento",
            paragrafos,
            Nota: quem is null ? "Qualquer dúvida, fale com a organização do evento." : $"Qualquer dúvida, fale com {quem}.",
            Motivo: $"Você recebeu este e-mail porque é cliente do evento {nomeEvento}.",
            Modelo: "relatorio-tarefas");
    }

    public static string NomeDaSituacao(TarefaDoRelatorio tarefa) => tarefa.Atrasada && tarefa.Situacao != SituacaoTarefa.Concluida
        ? "Em atraso"
        : tarefa.Situacao switch
        {
            SituacaoTarefa.Concluida => "Concluída",
            SituacaoTarefa.EmAndamento => "Em andamento",
            _ => "Pendente",
        };

    private static string Prazo(TarefaDoRelatorio tarefa) => tarefa.Prazo is DateOnly prazo ? $" · até {prazo.ToString("dd/MM", Pt)}" : "";

    private static string PrimeiraMinuscula(string texto) =>
        texto.StartsWith("Semana", StringComparison.Ordinal) || texto.StartsWith("De ", StringComparison.Ordinal) || texto.StartsWith("Evento", StringComparison.Ordinal)
            ? char.ToLower(texto[0], Pt) + texto[1..]
            : texto;
}
