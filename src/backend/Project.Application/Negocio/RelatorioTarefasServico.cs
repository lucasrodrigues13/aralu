using Project.Application.Comum;
using Project.Domain.Eventos;
using Project.Domain.Tarefas;

namespace Project.Application.Negocio;

/// <summary>Relatório de tarefas (SPEC-082 §12.3 e §12.4): leitura para a tela e envio por e-mail aos clientes do evento.</summary>
public sealed class RelatorioTarefasServico(IDados dados, IEnvioEmail email)
{
    /// <param name="liberados">Eventos que a assistente restrita pode ver; nulo quando vê todos.</param>
    public async Task<Resultado<RelatorioTarefas>> ObterAsync(
        Guid contaId,
        Guid? eventoId,
        DateOnly? inicio,
        DateOnly? fim,
        PublicoRelatorio publico,
        DateOnly hoje,
        IReadOnlySet<Guid>? liberados,
        CancellationToken ct)
    {
        if (ValidarPeriodo(inicio, fim) is { } erroPeriodo)
        {
            return Resultado<RelatorioTarefas>.Erro(Codigos.Validacao, erroPeriodo);
        }

        if (eventoId is not Guid id)
        {
            if (publico == PublicoRelatorio.Cliente)
            {
                return Resultado<RelatorioTarefas>.Erro(Codigos.Validacao, "Escolha o evento para o relatório da cliente.");
            }

            return Resultado<RelatorioTarefas>.Sucesso(await DeTodosOsEventosAsync(contaId, inicio, fim, hoje, liberados, ct));
        }

        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null || (liberados is not null && !liberados.Contains(id)))
        {
            return Resultado<RelatorioTarefas>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        return Resultado<RelatorioTarefas>.Sucesso(await DoEventoAsync(contaId, evento, inicio, fim, publico, hoje, ct));
    }

    public async Task<Resultado<RelatorioTarefasEnviado>> EnviarAsync(
        Guid contaId,
        EnviarRelatorioTarefas pedido,
        DateOnly hoje,
        IReadOnlySet<Guid>? liberados,
        CancellationToken ct)
    {
        if (MontagemRelatorioTarefas.Validar(pedido) is { } erro)
        {
            return Resultado<RelatorioTarefasEnviado>.Erro(Codigos.Validacao, erro);
        }

        var id = pedido.EventoId!.Value;
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null || (liberados is not null && !liberados.Contains(id)))
        {
            return Resultado<RelatorioTarefasEnviado>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        // Os endereços vêm do cadastro: a tela só manda os ids dos clientes, e cada um precisa ser cliente deste evento.
        var clientes = (await dados.ClientesDoEventoAsync(contaId, id, ct)).ToDictionary(cliente => cliente.Id);
        var escolhidos = pedido.Clientes!.Distinct().ToArray();
        if (escolhidos.Any(cliente => !clientes.ContainsKey(cliente)))
        {
            return Resultado<RelatorioTarefasEnviado>.Erro(Codigos.Validacao, "Escolha só clientes deste evento.");
        }

        var destinos = escolhidos
            .Select(cliente => clientes[cliente].Email?.Trim() ?? "")
            .ToArray();
        if (destinos.Any(string.IsNullOrWhiteSpace))
        {
            return Resultado<RelatorioTarefasEnviado>.Erro(Codigos.Validacao, "Um dos clientes escolhidos não tem e-mail cadastrado.");
        }

        var relatorio = await DoEventoAsync(contaId, evento, pedido.Inicio, pedido.Fim, PublicoRelatorio.Cliente, hoje, ct);
        var conteudo = MontagemRelatorioTarefas.Email(relatorio, pedido);

        // Como no aviso de mudança: um endereço recusado não interrompe os outros, e nada do destinatário vai para o log.
        var enviados = 0;
        var falhas = 0;
        foreach (var destino in destinos.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            try
            {
                await email.EnviarAsync(destino, conteudo, ct);
                enviados++;
            }
            catch (Exception falhaDeEnvio) when (falhaDeEnvio is not OperationCanceledException)
            {
                falhas++;
            }
        }

        return enviados == 0
            ? Resultado<RelatorioTarefasEnviado>.Erro(Codigos.Validacao, "Não foi possível enviar o relatório.")
            : Resultado<RelatorioTarefasEnviado>.Sucesso(new RelatorioTarefasEnviado(enviados, falhas));
    }

    private async Task<RelatorioTarefas> DoEventoAsync(
        Guid contaId,
        Evento evento,
        DateOnly? inicio,
        DateOnly? fim,
        PublicoRelatorio publico,
        DateOnly hoje,
        CancellationToken ct)
    {
        var tarefas = await dados.ListarTarefasAsync(contaId, evento.Id, ct);
        var perfil = await dados.ObterPerfilAsync(contaId, ct);
        var contatos = publico == PublicoRelatorio.Cliente
            ? (await dados.ClientesDoEventoAsync(contaId, evento.Id, ct))
                .OrderBy(cliente => cliente.Nome, StringComparer.CurrentCultureIgnoreCase)
                .Select(cliente => new ContatoDoRelatorio(
                    cliente.Id,
                    cliente.Nome,
                    !string.IsNullOrWhiteSpace(cliente.Email),
                    MontagemRelatorioTarefas.WhatsApp(cliente.Ddi, cliente.Celular)))
                .ToArray()
            : [];
        var cabecalho = new EventoDoRelatorio(
            evento.Id,
            evento.Nome,
            evento.Data,
            MontagemRelatorioTarefas.LocalDoEvento(evento),
            evento.Data is DateOnly data ? data.DayNumber - hoje.DayNumber : null);

        return MontagemRelatorioTarefas.Montar(
            tarefas,
            new Dictionary<Guid, string> { [evento.Id] = evento.Nome },
            await ServicosAsync(contaId, tarefas, ct),
            publico == PublicoRelatorio.Interno ? await dados.NomesResponsaveisAsync(contaId, ct) : new Dictionary<string, string>(),
            contaId,
            publico,
            inicio,
            fim,
            hoje,
            perfil?.NomeEmpresa,
            cabecalho,
            contatos,
            await EtapasAsync(contaId, tarefas, ct));
    }

    /// <summary>Uso interno com todos os eventos em andamento (só os liberados, para a assistente restrita).</summary>
    private async Task<RelatorioTarefas> DeTodosOsEventosAsync(
        Guid contaId,
        DateOnly? inicio,
        DateOnly? fim,
        DateOnly hoje,
        IReadOnlySet<Guid>? liberados,
        CancellationToken ct)
    {
        var todas = await dados.ListarTarefasAsync(contaId, null, ct);
        var contextos = await dados.ContextosEventoAsync(contaId, todas.Select(tarefa => tarefa.EventoId).Distinct().ToArray(), ct);
        var tarefas = todas
            .Where(tarefa => contextos.TryGetValue(tarefa.EventoId, out var contexto)
                && contexto.Situacao == SituacaoEvento.EmAndamento
                && (liberados is null || liberados.Contains(tarefa.EventoId)))
            .ToArray();
        var perfil = await dados.ObterPerfilAsync(contaId, ct);
        return MontagemRelatorioTarefas.Montar(
            tarefas,
            contextos.ToDictionary(item => item.Key, item => item.Value.Nome),
            await ServicosAsync(contaId, tarefas, ct),
            await dados.NomesResponsaveisAsync(contaId, ct),
            contaId,
            PublicoRelatorio.Interno,
            inicio,
            fim,
            hoje,
            perfil?.NomeEmpresa,
            etapas: await EtapasAsync(contaId, tarefas, ct));
    }

    private Task<IReadOnlyDictionary<Guid, string>> ServicosAsync(Guid contaId, IReadOnlyList<Tarefa> tarefas, CancellationToken ct) =>
        dados.NomesDeServicosAsync(
            contaId,
            tarefas.Where(tarefa => tarefa.ServicoEventoId is not null).Select(tarefa => tarefa.ServicoEventoId!.Value).Distinct().ToArray(),
            ct);

    private Task<IReadOnlyDictionary<Guid, string>> EtapasAsync(Guid contaId, IReadOnlyList<Tarefa> tarefas, CancellationToken ct) =>
        dados.NomesDeEtapasAsync(
            contaId,
            tarefas.Where(tarefa => tarefa.EtapaEventoId is not null).Select(tarefa => tarefa.EtapaEventoId!.Value).Distinct().ToArray(),
            ct);

    private static string? ValidarPeriodo(DateOnly? inicio, DateOnly? fim)
    {
        if ((inicio is null) != (fim is null))
        {
            return "Informe o início e o fim do período.";
        }

        return inicio is DateOnly de && fim is DateOnly ate && ate < de ? "O fim não pode ser anterior ao início." : null;
    }
}
