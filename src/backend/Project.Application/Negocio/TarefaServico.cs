using Project.Application.Comum;
using Project.Domain.Eventos;
using Project.Domain.Tarefas;
using Project.Domain.Comum;

namespace Project.Application.Negocio;

public sealed record ResponsavelPedido(PapelResponsavel Papel, string? ReferenciaId = null);

public sealed record ItemChecklistPedido(
    string? Texto,
    bool Feito,
    bool Cancelado = false,
    DateOnly? Prazo = null,
    ResponsavelPedido? Responsavel = null,
    int? PrazoRelativo = null);

public sealed record MarcarItemChecklist(bool Feito, bool Cancelado);

public sealed record ConcluirTarefa(bool Concluida);

/// <summary>
/// Prazo (SPEC-012 v3 §8.1): <c>PrazoRelativo</c> preenchido = relativo à data do evento (o <c>Prazo</c> enviado é
/// ignorado e vira o prazo efetivo); senão <c>Prazo</c> é a data exata; os dois nulos = sem prazo.
/// </summary>
public sealed record SalvarTarefa(
    string? Titulo,
    string? Descricao,
    DateOnly? Prazo,
    SituacaoTarefa? Situacao,
    PrioridadeTarefa? Prioridade,
    VisibilidadeTarefa? Visibilidade,
    Guid? ServicoEventoId,
    bool AtualizarServico,
    IReadOnlyList<ResponsavelPedido>? Responsaveis,
    IReadOnlyList<ItemChecklistPedido>? Checklist,
    int? PrazoRelativo = null,
    Guid? EtapaEventoId = null);

public sealed record ComentarioPedido(string? Texto);

public sealed record ResponsavelLeitura(PapelResponsavel Papel, string? ReferenciaId);

public sealed record ItemChecklistLeitura(
    Guid Id,
    string Texto,
    bool Feito,
    bool Cancelado,
    DateOnly? Prazo,
    ResponsavelLeitura? Responsavel,
    int? PrazoRelativo);

public sealed record AnexoTarefaLeitura(Guid Id, Guid ArquivoId, string Nome, string TipoConteudo, DateTimeOffset EnviadoEm);

public sealed record ComentarioLeitura(Guid Id, string AutorContaId, string Texto, DateTimeOffset CriadoEm);

public sealed record TarefaLeitura(
    Guid Id,
    Guid EventoId,
    string Evento,
    string Titulo,
    string? Descricao,
    int? PrazoRelativo,
    DateOnly? Prazo,
    SituacaoTarefa Situacao,
    string ResponsavelContaId,
    PrioridadeTarefa Prioridade,
    VisibilidadeTarefa Visibilidade,
    Guid? ServicoEventoId,
    string? Servico,
    IReadOnlyList<ResponsavelLeitura> Responsaveis,
    IReadOnlyList<ItemChecklistLeitura> Checklist,
    IReadOnlyList<ComentarioLeitura> Comentarios,
    IReadOnlyList<AnexoTarefaLeitura> Anexos,
    GrupoPrazo? GrupoPrazo,
    bool EventoEmAndamento,
    IReadOnlyList<string> Tags,
    bool Atrasada = false,
    Guid? EtapaEventoId = null,
    string? Etapa = null);

/// <summary>Etapa do evento (SPEC-083): grupo de tarefas com nome livre, no mesmo nível do serviço.</summary>
public sealed record EtapaEventoLeitura(Guid Id, string Nome, int Ordem);

public sealed record SalvarEtapaEvento(string? Nome);

public sealed record ContextoEvento(string Nome, SituacaoEvento Situacao, DateTimeOffset? CriadoEm, IReadOnlyList<string> Tags);

public sealed class TarefaServico(IDados dados, Arquivos.IArmazenamentoArquivo armazenamento)
{
    /// <summary>Anexa um arquivo à tarefa (SPEC-003 §6.6): JPG, JPEG, PNG ou PDF até 5 MB, fotos reduzidas.</summary>
    public async Task<Resultado<TarefaLeitura>> AnexarAsync(
        Guid contaId,
        Guid id,
        Stream conteudo,
        string? nomeArquivo,
        DateOnly hoje,
        CancellationToken ct)
    {
        var tarefa = await dados.ObterTarefaAsync(contaId, id, ct);
        if (tarefa is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (await dados.SituacaoDoEventoAsync(contaId, tarefa.EventoId, ct) != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        var guardado = await armazenamento.GuardarDocumentoAsync(conteudo, nomeArquivo, contaId, ct);
        if (!guardado.Ok)
        {
            return Resultado<TarefaLeitura>.Erro(guardado.Falha!.Codigo, guardado.Falha.Mensagem);
        }

        await dados.InserirAnexoTarefaAsync(new AnexoTarefa
        {
            Id = Guid.NewGuid(),
            TarefaId = tarefa.Id,
            ArquivoId = guardado.Valor!.Id,
            Nome = guardado.Valor.NomeOriginal,
            TipoConteudo = guardado.Valor.TipoConteudo,
            EnviadoEm = Relogio.Agora,
        }, ct);
        return Resultado<TarefaLeitura>.Sucesso(await RelerAsync(contaId, tarefa, hoje, ct));
    }

    public async Task<Resultado<TarefaLeitura>> RemoverAnexoAsync(Guid contaId, Guid id, Guid anexoId, DateOnly hoje, CancellationToken ct)
    {
        var tarefa = await dados.ObterTarefaAsync(contaId, id, ct);
        if (tarefa is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (await dados.SituacaoDoEventoAsync(contaId, tarefa.EventoId, ct) != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        var arquivoId = await dados.RemoverAnexoTarefaAsync(tarefa.Id, anexoId, ct);
        if (arquivoId is not Guid removido)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        await armazenamento.DescartarAsync(removido, ct);
        return Resultado<TarefaLeitura>.Sucesso(await RelerAsync(contaId, tarefa, hoje, ct));
    }

    private async Task<TarefaLeitura> RelerAsync(Guid contaId, Tarefa tarefa, DateOnly hoje, CancellationToken ct)
    {
        var atual = (await dados.ListarTarefasAsync(contaId, tarefa.EventoId, ct)).Single(item => item.Id == tarefa.Id);
        return await LerUmaAsync(contaId, atual, hoje, ct);
    }

    public async Task<Resultado<IReadOnlyList<TarefaLeitura>>> DoEventoAsync(Guid contaId, Guid eventoId, DateOnly hoje, CancellationToken ct)
    {
        if (!await dados.EventoDaContaAsync(contaId, eventoId, ct))
        {
            return Resultado<IReadOnlyList<TarefaLeitura>>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var tarefas = await dados.ListarTarefasAsync(contaId, eventoId, ct);
        return Resultado<IReadOnlyList<TarefaLeitura>>.Sucesso(await LerListaAsync(contaId, tarefas, hoje, ct));
    }

    public async Task<IReadOnlyList<TarefaLeitura>> DaContaAsync(Guid contaId, DateOnly hoje, CancellationToken ct)
    {
        var tarefas = await dados.ListarTarefasAsync(contaId, null, ct);
        return await LerListaAsync(contaId, tarefas, hoje, ct);
    }

    /// <summary>
    /// Lista de Tarefas com período (SPEC-074): só não concluídas, de eventos em andamento (e liberados), pela mesma regra
    /// dos cartões da Hoje.
    /// </summary>
    public async Task<IReadOnlyList<TarefaLeitura>> DaContaNoPeriodoAsync(
        Guid contaId,
        PeriodoTarefa periodo,
        DateOnly hoje,
        IReadOnlyCollection<Guid>? eventosLiberados,
        CancellationToken ct)
    {
        var tarefas = await dados.ListarTarefasDoPeriodoAsync(contaId, periodo, hoje, eventosLiberados, ct);
        return await LerListaAsync(contaId, tarefas, hoje, ct);
    }

    public async Task<Resultado<TarefaLeitura>> CriarAsync(Guid contaId, Guid eventoId, SalvarTarefa pedido, DateOnly hoje, CancellationToken ct)
    {
        var situacaoEvento = await dados.SituacaoDoEventoAsync(contaId, eventoId, ct);
        if (situacaoEvento is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (situacaoEvento != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        var titulo = Domain.Comum.Texto.Limpo(pedido.Titulo);
        if (titulo is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "Informe o título.");
        }

        if (FalhaDePrazo(pedido) is Falha prazoInvalido)
        {
            return Resultado<TarefaLeitura>.Erro(prazoInvalido.Codigo, prazoInvalido.Mensagem);
        }

        if (FalhaDeEnum(pedido.Prioridade, "Escolha a prioridade.") is Falha prioridade)
        {
            return Resultado<TarefaLeitura>.Erro(prioridade.Codigo, prioridade.Mensagem);
        }

        if (FalhaDeEnum(pedido.Visibilidade, "Escolha a visibilidade.") is Falha visibilidade)
        {
            return Resultado<TarefaLeitura>.Erro(visibilidade.Codigo, visibilidade.Mensagem);
        }

        if (pedido.Responsaveis is not null
            && ValidarResponsaveis(pedido.Responsaveis, await ReferenciasPermitidasAsync(contaId, null, ct)) is Falha responsaveis)
        {
            return Resultado<TarefaLeitura>.Erro(responsaveis.Codigo, responsaveis.Mensagem);
        }

        if (pedido.Checklist is not null
            && ValidarChecklist(pedido.Checklist, await ReferenciasPermitidasAsync(contaId, null, ct)) is Falha checklist)
        {
            return Resultado<TarefaLeitura>.Erro(checklist.Codigo, checklist.Mensagem);
        }

        // Cliente responsável da tarefa ou de um item exige visibilidade Cliente ou Compartilhada (SPEC-075 §5.1).
        if (VisibilidadeDaCliente.Erro(
                pedido.Visibilidade ?? VisibilidadeTarefa.SoEu,
                VisibilidadeDaCliente.ClienteResponsavel(
                    (pedido.Responsaveis ?? []).Select(responsavel => responsavel.Papel),
                    (pedido.Checklist ?? []).Select(item => item.Responsavel?.Papel))) is { } erroVisibilidade)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, erroVisibilidade);
        }

        if (await FalhaDeGrupoAsync(contaId, eventoId, pedido, ct) is Falha grupo)
        {
            return Resultado<TarefaLeitura>.Erro(grupo.Codigo, grupo.Mensagem);
        }

        var tarefa = new Tarefa
        {
            Id = Guid.NewGuid(),
            EventoId = eventoId,
            ContaId = contaId,
            Titulo = titulo,
            Descricao = Domain.Comum.Texto.Limpo(pedido.Descricao),
            PrazoRelativo = pedido.PrazoRelativo,
            Situacao = SituacaoTarefa.Pendente,
            ResponsavelContaId = contaId.ToString(),
            Prioridade = pedido.Prioridade ?? PrioridadeTarefa.Media,
            Visibilidade = pedido.Visibilidade ?? VisibilidadeTarefa.SoEu,
            ServicoEventoId = pedido.AtualizarServico ? pedido.ServicoEventoId : null,
            EtapaEventoId = pedido.AtualizarServico ? pedido.EtapaEventoId : null,
        };
        AplicarResponsaveis(tarefa, contaId, pedido.Responsaveis);
        AplicarChecklist(tarefa, contaId, pedido.Checklist);
        var dataEvento = await dados.DataDoEventoAsync(contaId, eventoId, ct);
        tarefa.Prazo = pedido.PrazoRelativo is null ? pedido.Prazo : null;
        PrazosRelativos.Recalcular(tarefa, dataEvento);
        await dados.InserirTarefaAsync(tarefa, ct);
        return Resultado<TarefaLeitura>.Sucesso(await LerUmaAsync(contaId, tarefa, hoje, ct));
    }

    public async Task<Resultado<TarefaLeitura>> AtualizarAsync(Guid contaId, Guid id, SalvarTarefa pedido, DateOnly hoje, CancellationToken ct)
    {
        var tarefa = await dados.ObterTarefaAsync(contaId, id, ct);
        if (tarefa is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var situacaoEvento = await dados.SituacaoDoEventoAsync(contaId, tarefa.EventoId, ct);
        if (situacaoEvento != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        var titulo = Domain.Comum.Texto.Limpo(pedido.Titulo);
        if (titulo is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "Informe o título.");
        }

        if (pedido.Situacao is not SituacaoTarefa situacao || !Enum.IsDefined(situacao))
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "Escolha a situação da tarefa.");
        }

        if (FalhaDePrazo(pedido) is Falha prazoInvalido)
        {
            return Resultado<TarefaLeitura>.Erro(prazoInvalido.Codigo, prazoInvalido.Mensagem);
        }

        if (FalhaDeEnum(pedido.Prioridade, "Escolha a prioridade.") is Falha prioridade)
        {
            return Resultado<TarefaLeitura>.Erro(prioridade.Codigo, prioridade.Mensagem);
        }

        if (FalhaDeEnum(pedido.Visibilidade, "Escolha a visibilidade.") is Falha visibilidade)
        {
            return Resultado<TarefaLeitura>.Erro(visibilidade.Codigo, visibilidade.Mensagem);
        }

        if (pedido.Responsaveis is not null
            && ValidarResponsaveis(pedido.Responsaveis, await ReferenciasPermitidasAsync(contaId, tarefa, ct)) is Falha responsaveis)
        {
            return Resultado<TarefaLeitura>.Erro(responsaveis.Codigo, responsaveis.Mensagem);
        }

        if (pedido.Checklist is not null
            && ValidarChecklist(pedido.Checklist, await ReferenciasDosItensPermitidasAsync(contaId, tarefa, ct)) is Falha checklist)
        {
            return Resultado<TarefaLeitura>.Erro(checklist.Codigo, checklist.Mensagem);
        }

        // Estado final: o que o pedido traz ou, se vier nulo, o que a tarefa já tem. Tirar a cliente não volta a visibilidade para Só eu.
        var visibilidadeFinal = pedido.Visibilidade ?? tarefa.Visibilidade;
        if (visibilidadeFinal == VisibilidadeTarefa.SoEu)
        {
            var atuais = pedido.Responsaveis is null || pedido.Checklist is null
                ? await dados.PapeisDaTarefaAsync(tarefa.Id, ct)
                : (Responsaveis: [], Itens: []);
            var responsaveisFinais = pedido.Responsaveis?.Select(responsavel => responsavel.Papel) ?? atuais.Responsaveis;
            var itensFinais = pedido.Checklist?.Select(item => item.Responsavel?.Papel) ?? atuais.Itens.Select(papel => (PapelResponsavel?)papel);
            if (VisibilidadeDaCliente.Erro(visibilidadeFinal, VisibilidadeDaCliente.ClienteResponsavel(responsaveisFinais, itensFinais)) is { } erroVisibilidade)
            {
                return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, erroVisibilidade);
            }
        }

        if (await FalhaDeGrupoAsync(contaId, tarefa.EventoId, pedido, ct) is Falha grupo)
        {
            return Resultado<TarefaLeitura>.Erro(grupo.Codigo, grupo.Mensagem);
        }

        tarefa.Titulo = titulo;
        var dataDoEvento = await dados.DataDoEventoAsync(contaId, tarefa.EventoId, ct);
        tarefa.Descricao = Domain.Comum.Texto.Limpo(pedido.Descricao);
        tarefa.PrazoRelativo = pedido.PrazoRelativo;
        tarefa.Prazo = pedido.PrazoRelativo is int relativo ? PrazosRelativos.Efetivo(dataDoEvento, relativo) : pedido.Prazo;
        tarefa.Situacao = situacao;
        if (pedido.Prioridade is PrioridadeTarefa novaPrioridade)
        {
            tarefa.Prioridade = novaPrioridade;
        }

        if (pedido.Visibilidade is VisibilidadeTarefa novaVisibilidade)
        {
            tarefa.Visibilidade = novaVisibilidade;
        }

        // O grupo da tarefa (serviço ou etapa) muda junto: escolher um tira o outro (SPEC-083).
        if (pedido.AtualizarServico)
        {
            tarefa.ServicoEventoId = pedido.ServicoEventoId;
            tarefa.EtapaEventoId = pedido.EtapaEventoId;
        }

        if (pedido.Responsaveis is not null)
        {
            await dados.SubstituirResponsaveisAsync(tarefa.Id, MontarResponsaveis(tarefa, contaId, pedido.Responsaveis), ct);
        }

        if (pedido.Checklist is not null)
        {
            var itens = MontarChecklist(tarefa, contaId, pedido.Checklist);
            foreach (var item in itens.Where(item => item.PrazoRelativo is not null))
            {
                item.Prazo = PrazosRelativos.Efetivo(dataDoEvento, item.PrazoRelativo);
            }

            await dados.SubstituirChecklistAsync(tarefa.Id, itens, ct);
        }

        await dados.SalvarTarefaAsync(ct);
        return Resultado<TarefaLeitura>.Sucesso(await LerUmaAsync(contaId, tarefa, hoje, ct));
    }

    public async Task<Resultado<TarefaLeitura>> ComentarAsync(Guid contaId, Guid id, ComentarioPedido pedido, DateOnly hoje, CancellationToken ct, Guid? autorMembroId = null)
    {
        var tarefa = await dados.ObterTarefaAsync(contaId, id, ct);
        if (tarefa is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var situacaoEvento = await dados.SituacaoDoEventoAsync(contaId, tarefa.EventoId, ct);
        if (situacaoEvento != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        var texto = Domain.Comum.Texto.Limpo(pedido.Texto);
        if (texto is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "Informe o comentário.");
        }

        await dados.InserirComentarioAsync(new ComentarioTarefa
        {
            Id = Guid.NewGuid(),
            TarefaId = tarefa.Id,
            AutorContaId = contaId.ToString(),
            AutorMembroId = autorMembroId,
            Texto = texto,
            CriadoEm = Relogio.Agora,
        }, ct);
        return Resultado<TarefaLeitura>.Sucesso(await LerUmaAsync(contaId, tarefa, hoje, ct));
    }

    public async Task<Resultado<IReadOnlyList<EtapaEventoLeitura>>> EtapasDoEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct)
    {
        if (!await dados.EventoDaContaAsync(contaId, eventoId, ct))
        {
            return Resultado<IReadOnlyList<EtapaEventoLeitura>>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        return Resultado<IReadOnlyList<EtapaEventoLeitura>>.Sucesso(
            (await dados.ListarEtapasEventoAsync(contaId, eventoId, ct)).Select(LerEtapa).ToArray());
    }

    /// <summary>Cria uma etapa no evento (SPEC-083): nome obrigatório e único no evento, sem diferenciar maiúsculas.</summary>
    public async Task<Resultado<EtapaEventoLeitura>> CriarEtapaAsync(Guid contaId, Guid eventoId, SalvarEtapaEvento pedido, CancellationToken ct)
    {
        var situacaoEvento = await dados.SituacaoDoEventoAsync(contaId, eventoId, ct);
        if (situacaoEvento is null)
        {
            return Resultado<EtapaEventoLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (situacaoEvento != SituacaoEvento.EmAndamento)
        {
            return Resultado<EtapaEventoLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        var etapas = await dados.ListarEtapasEventoAsync(contaId, eventoId, ct);
        if (FalhaDeNomeDaEtapa(pedido.Nome, etapas, null) is Falha falha)
        {
            return Resultado<EtapaEventoLeitura>.Erro(falha.Codigo, falha.Mensagem);
        }

        var etapa = new EtapaEvento
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            EventoId = eventoId,
            Nome = Domain.Comum.Texto.Limpo(pedido.Nome)!,
            Ordem = etapas.Count == 0 ? 0 : etapas.Max(item => item.Ordem) + 1,
        };
        await dados.InserirEtapaEventoAsync(etapa, ct);
        return Resultado<EtapaEventoLeitura>.Sucesso(LerEtapa(etapa));
    }

    public async Task<Resultado<EtapaEventoLeitura>> RenomearEtapaAsync(Guid contaId, Guid eventoId, Guid etapaId, SalvarEtapaEvento pedido, CancellationToken ct)
    {
        var etapa = await dados.ObterEtapaEventoAsync(contaId, eventoId, etapaId, ct);
        if (etapa is null)
        {
            return Resultado<EtapaEventoLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (await dados.SituacaoDoEventoAsync(contaId, eventoId, ct) != SituacaoEvento.EmAndamento)
        {
            return Resultado<EtapaEventoLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        if (FalhaDeNomeDaEtapa(pedido.Nome, await dados.ListarEtapasEventoAsync(contaId, eventoId, ct), etapa.Id) is Falha falha)
        {
            return Resultado<EtapaEventoLeitura>.Erro(falha.Codigo, falha.Mensagem);
        }

        etapa.Nome = Domain.Comum.Texto.Limpo(pedido.Nome)!;
        await dados.SalvarEtapaEventoAsync(ct);
        return Resultado<EtapaEventoLeitura>.Sucesso(LerEtapa(etapa));
    }

    /// <summary>Remove a etapa do evento; as tarefas dela ficam sem grupo ("Sem serviço"). Nenhuma tarefa é apagada.</summary>
    public async Task<Resultado<bool>> RemoverEtapaAsync(Guid contaId, Guid eventoId, Guid etapaId, CancellationToken ct)
    {
        var etapa = await dados.ObterEtapaEventoAsync(contaId, eventoId, etapaId, ct);
        if (etapa is null)
        {
            return Resultado<bool>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (await dados.SituacaoDoEventoAsync(contaId, eventoId, ct) != SituacaoEvento.EmAndamento)
        {
            return Resultado<bool>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        await dados.RemoverEtapaEventoAsync(etapa.Id, ct);
        return Resultado<bool>.Sucesso(true);
    }

    private static EtapaEventoLeitura LerEtapa(EtapaEvento etapa) => new(etapa.Id, etapa.Nome, etapa.Ordem);

    private static Falha? FalhaDeNomeDaEtapa(string? nome, IReadOnlyList<EtapaEvento> etapas, Guid? ignorar)
    {
        var limpo = Domain.Comum.Texto.Limpo(nome);
        if (limpo is null)
        {
            return new Falha(Codigos.Validacao, "Informe o nome da etapa.");
        }

        if (limpo.Length > EtapaModelo.NomeMaximo)
        {
            return new Falha(Codigos.Validacao, $"Use até {EtapaModelo.NomeMaximo} caracteres no nome da etapa.");
        }

        var chave = Domain.Comum.Texto.ChaveComparacao(limpo);
        return etapas.Any(etapa => etapa.Id != ignorar && Domain.Comum.Texto.ChaveComparacao(etapa.Nome) == chave)
            ? new Falha(Codigos.Validacao, $"Já existe uma etapa chamada \"{limpo}\" neste evento.")
            : null;
    }

    /// <summary>
    /// Grupo da tarefa (SPEC-083): serviço ou etapa do próprio evento, nunca os dois. Só vale quando o pedido muda o
    /// grupo (<c>AtualizarServico</c>); mandar a etapa sem isso também é recusado, para o pedido não ser ignorado calado.
    /// </summary>
    private async Task<Falha?> FalhaDeGrupoAsync(Guid contaId, Guid eventoId, SalvarTarefa pedido, CancellationToken ct)
    {
        if (pedido.ServicoEventoId is not null && pedido.EtapaEventoId is not null)
        {
            return new Falha(Codigos.Validacao, ModeloServico.ServicoEEtapa);
        }

        if (!pedido.AtualizarServico)
        {
            return pedido.EtapaEventoId is null
                ? null
                : new Falha(Codigos.Validacao, "Para mudar a etapa da tarefa, envie atualizarServico.");
        }

        if (pedido.ServicoEventoId is Guid servicoId
            && await dados.ObterServicoEventoAsync(contaId, eventoId, servicoId, ct) is null)
        {
            return new Falha(Codigos.Validacao, "Escolha um serviço deste evento.");
        }

        if (pedido.EtapaEventoId is Guid etapaId
            && !(await dados.ListarEtapasEventoAsync(contaId, eventoId, ct)).Any(etapa => etapa.Id == etapaId))
        {
            return new Falha(Codigos.Validacao, "Escolha uma etapa deste evento.");
        }

        return null;
    }

    /// <summary>Marca um item da checklist como feito, cancelado (riscado) ou pendente, sem regravar a tarefa.</summary>
    public async Task<Resultado<TarefaLeitura>> MarcarItemChecklistAsync(
        Guid contaId,
        Guid id,
        Guid itemId,
        MarcarItemChecklist pedido,
        DateOnly hoje,
        CancellationToken ct)
    {
        var tarefa = await dados.ObterTarefaAsync(contaId, id, ct);
        if (tarefa is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var situacaoEvento = await dados.SituacaoDoEventoAsync(contaId, tarefa.EventoId, ct);
        if (situacaoEvento != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        if (pedido.Feito && pedido.Cancelado)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O item não pode estar feito e cancelado ao mesmo tempo.");
        }

        if (!await dados.MarcarItemChecklistAsync(tarefa.Id, itemId, pedido.Feito, pedido.Cancelado, ct))
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var atual = (await dados.ListarTarefasAsync(contaId, tarefa.EventoId, ct)).Single(item => item.Id == tarefa.Id);
        if (SituacaoPelaChecklist(tarefa.Situacao, atual.Checklist) is SituacaoTarefa nova)
        {
            tarefa.Situacao = nova;
            await dados.SalvarTarefaAsync(ct);
            atual.Situacao = nova;
        }

        return Resultado<TarefaLeitura>.Sucesso(await LerUmaAsync(contaId, atual, hoje, ct));
    }

    /// <summary>Marca a tarefa como concluída ou a reabre (volta para pendente), sem regravar o resto.</summary>
    public async Task<Resultado<TarefaLeitura>> ConcluirAsync(Guid contaId, Guid id, bool concluida, DateOnly hoje, CancellationToken ct)
    {
        var tarefa = await dados.ObterTarefaAsync(contaId, id, ct);
        if (tarefa is null)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (await dados.SituacaoDoEventoAsync(contaId, tarefa.EventoId, ct) != SituacaoEvento.EmAndamento)
        {
            return Resultado<TarefaLeitura>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        if (concluida != (tarefa.Situacao == SituacaoTarefa.Concluida))
        {
            tarefa.Situacao = concluida ? SituacaoTarefa.Concluida : SituacaoTarefa.Pendente;
            await dados.SalvarTarefaAsync(ct);
        }

        return Resultado<TarefaLeitura>.Sucesso(await RelerAsync(contaId, tarefa, hoje, ct));
    }

    /// <summary>
    /// Todos os itens válidos (não cancelados) feitos conclui a tarefa; desmarcar um item de tarefa concluída a reabre.
    /// Devolve null quando a situação não muda.
    /// </summary>
    public static SituacaoTarefa? SituacaoPelaChecklist(SituacaoTarefa atual, IReadOnlyCollection<ItemChecklistTarefa> checklist)
    {
        var validos = checklist.Where(item => !item.Cancelado).ToArray();
        if (validos.Length == 0)
        {
            return null;
        }

        var completa = validos.All(item => item.Feito);
        if (completa && atual != SituacaoTarefa.Concluida)
        {
            return SituacaoTarefa.Concluida;
        }

        return !completa && atual == SituacaoTarefa.Concluida ? SituacaoTarefa.Pendente : null;
    }

    private async Task<IReadOnlyList<TarefaLeitura>> LerListaAsync(Guid contaId, IReadOnlyList<Tarefa> tarefas, DateOnly hoje, CancellationToken ct)
    {
        var ids = tarefas.Select(tarefa => tarefa.EventoId).Distinct().ToArray();
        var contextos = await dados.ContextosEventoAsync(contaId, ids, ct);
        var servicos = await dados.NomesDeServicosAsync(
            contaId,
            tarefas.Where(tarefa => tarefa.ServicoEventoId is not null).Select(tarefa => tarefa.ServicoEventoId!.Value).Distinct().ToArray(),
            ct);
        var etapas = await dados.NomesDeEtapasAsync(
            contaId,
            tarefas.Where(tarefa => tarefa.EtapaEventoId is not null).Select(tarefa => tarefa.EtapaEventoId!.Value).Distinct().ToArray(),
            ct);
        return tarefas.Select(tarefa => Ler(tarefa, contextos, servicos, etapas, hoje)).ToArray();
    }

    private async Task<TarefaLeitura> LerUmaAsync(Guid contaId, Tarefa tarefa, DateOnly hoje, CancellationToken ct)
    {
        var lista = await LerListaAsync(contaId, [tarefa], hoje, ct);
        return lista[0];
    }

    private static TarefaLeitura Ler(
        Tarefa tarefa,
        IReadOnlyDictionary<Guid, ContextoEvento> contextos,
        IReadOnlyDictionary<Guid, string> servicos,
        IReadOnlyDictionary<Guid, string> etapas,
        DateOnly hoje)
    {
        contextos.TryGetValue(tarefa.EventoId, out var contexto);
        var criadoEm = contexto?.CriadoEm is DateTimeOffset criado ? HorarioBrasil.Data(criado) : (DateOnly?)null;
        string? servico = null;
        if (tarefa.ServicoEventoId is Guid servicoId)
        {
            servicos.TryGetValue(servicoId, out servico);
        }

        string? etapa = null;
        if (tarefa.EtapaEventoId is Guid etapaId)
        {
            etapas.TryGetValue(etapaId, out etapa);
        }

        var responsaveis = tarefa.Responsaveis
            .Select(item => new ResponsavelLeitura(item.Papel, item.ReferenciaId))
            .ToArray();
        if (responsaveis.Length == 0)
        {
            responsaveis = [new ResponsavelLeitura(PapelResponsavel.Organizer, tarefa.ResponsavelContaId)];
        }

        return new TarefaLeitura(
            tarefa.Id,
            tarefa.EventoId,
            contexto?.Nome ?? "",
            tarefa.Titulo,
            tarefa.Descricao,
            tarefa.PrazoRelativo,
            tarefa.Prazo,
            tarefa.Situacao,
            tarefa.ResponsavelContaId,
            tarefa.Prioridade,
            tarefa.Visibilidade,
            tarefa.ServicoEventoId,
            servico,
            responsaveis,
            tarefa.Checklist
                .OrderBy(item => item.Ordem)
                .Select(item => new ItemChecklistLeitura(
                    item.Id,
                    item.Texto,
                    item.Feito,
                    item.Cancelado,
                    item.Prazo,
                    item.ResponsavelPapel is PapelResponsavel papel ? new ResponsavelLeitura(papel, item.ResponsavelReferenciaId) : null,
                    item.PrazoRelativo))
                .ToArray(),
            tarefa.Comentarios
                .OrderBy(item => item.CriadoEm)
                .Select(item => new ComentarioLeitura(item.Id, item.AutorContaId, item.Texto, item.CriadoEm))
                .ToArray(),
            tarefa.Anexos
                .OrderBy(item => item.EnviadoEm)
                .Select(item => new AnexoTarefaLeitura(item.Id, item.ArquivoId, item.Nome, item.TipoConteudo, item.EnviadoEm))
                .ToArray(),
            GruposDePrazo.Classificar(tarefa.Situacao, tarefa.Prazo, criadoEm, hoje),
            contexto?.Situacao == SituacaoEvento.EmAndamento,
            contexto?.Tags ?? [],
            RegrasPeriodoTarefa.Atrasada(tarefa.Situacao, tarefa.Prazo, hoje),
            tarefa.EtapaEventoId,
            etapa);
    }

    private static void AplicarResponsaveis(Tarefa tarefa, Guid contaId, IReadOnlyList<ResponsavelPedido>? pedidos)
    {
        tarefa.Responsaveis.AddRange(MontarResponsaveis(tarefa, contaId, pedidos));
    }

    private static List<ResponsavelTarefa> MontarResponsaveis(Tarefa tarefa, Guid contaId, IReadOnlyList<ResponsavelPedido>? pedidos)
    {
        var lista = pedidos is { Count: > 0 }
            ? pedidos
            : [new ResponsavelPedido(PapelResponsavel.Organizer)];
        return lista.Select(pedido => new ResponsavelTarefa
        {
            Id = Guid.NewGuid(),
            TarefaId = tarefa.Id,
            Papel = pedido.Papel,
            ReferenciaId = pedido.Papel switch
            {
                PapelResponsavel.Organizer => contaId.ToString(),
                PapelResponsavel.Assistente => pedido.ReferenciaId,
                _ => null,
            },
        }).ToList();
    }

    /// <summary>Assistentes que podem ser marcadas: as ativas da conta e as que já estão na tarefa (SPEC-032 §6.6).</summary>
    private async Task<HashSet<string>> ReferenciasPermitidasAsync(Guid contaId, Tarefa? atual, CancellationToken ct)
    {
        var ativas = (await dados.IdsAssistentesAtivasAsync(contaId, ct)).Select(id => id.ToString()).ToHashSet();
        if (atual is not null)
        {
            foreach (var item in atual.Responsaveis.Where(item => item.Papel == PapelResponsavel.Assistente && item.ReferenciaId is not null))
            {
                ativas.Add(item.ReferenciaId!);
            }
        }

        return ativas;
    }

    private static void AplicarChecklist(Tarefa tarefa, Guid contaId, IReadOnlyList<ItemChecklistPedido>? pedidos)
    {
        if (pedidos is null)
        {
            return;
        }

        tarefa.Checklist.AddRange(MontarChecklist(tarefa, contaId, pedidos));
    }

    private static List<ItemChecklistTarefa> MontarChecklist(Tarefa tarefa, Guid contaId, IReadOnlyList<ItemChecklistPedido> pedidos)
    {
        var ordem = 0;
        return pedidos.Select(pedido => new ItemChecklistTarefa
        {
            Id = Guid.NewGuid(),
            TarefaId = tarefa.Id,
            Texto = Domain.Comum.Texto.Limpo(pedido.Texto) ?? "",
            Feito = pedido.Feito && !pedido.Cancelado,
            Cancelado = pedido.Cancelado,
            Ordem = ordem++,
            Prazo = pedido.PrazoRelativo is null ? pedido.Prazo : null,
            PrazoRelativo = pedido.PrazoRelativo,
            ResponsavelPapel = pedido.Responsavel?.Papel,
            ResponsavelReferenciaId = pedido.Responsavel?.Papel switch
            {
                PapelResponsavel.Organizer => contaId.ToString(),
                PapelResponsavel.Assistente => pedido.Responsavel.ReferenciaId,
                _ => null,
            },
        }).ToList();
    }

    private static Falha? FalhaDePrazo(SalvarTarefa pedido)
    {
        if (!PrazosRelativos.Valido(pedido.PrazoRelativo)
            || (pedido.Checklist ?? []).Any(item => !PrazosRelativos.Valido(item.PrazoRelativo)))
        {
            return new Falha(Codigos.Validacao, "Use um prazo de até 999 meses antes ou depois do evento.");
        }

        return null;
    }

    private static Falha? FalhaDeEnum<TEnum>(TEnum? valor, string mensagem)
        where TEnum : struct, Enum =>
        valor is TEnum definido && !Enum.IsDefined(definido) ? new Falha(Codigos.Validacao, mensagem) : null;

    private static Falha? ValidarResponsaveis(IReadOnlyList<ResponsavelPedido> pedidos, IReadOnlySet<string> assistentesPermitidas)
    {
        if (pedidos.Count == 0)
        {
            return new Falha(Codigos.Validacao, "Informe ao menos um responsável.");
        }

        var vistos = new HashSet<string>();
        foreach (var pedido in pedidos)
        {
            if (!Enum.IsDefined(pedido.Papel))
            {
                return new Falha(Codigos.Validacao, "Escolha o responsável.");
            }

            if (pedido.Papel == PapelResponsavel.Equipe)
            {
                return new Falha(Codigos.Validacao, "Membro da equipe ainda não pode ser responsável.");
            }

            // Assistente sem referência é o papel: todas as assistentes ativas (SPEC-012 v3 §8.3).
            if (pedido.Papel == PapelResponsavel.Assistente
                && pedido.ReferenciaId is not null && !assistentesPermitidas.Contains(pedido.ReferenciaId))
            {
                return new Falha(Codigos.Validacao, "Escolha uma assistente ativa da conta.");
            }

            if (!vistos.Add($"{pedido.Papel}:{pedido.ReferenciaId}"))
            {
                return new Falha(Codigos.Validacao, "Responsável repetido.");
            }
        }

        return null;
    }

    private static Falha? ValidarChecklist(IReadOnlyList<ItemChecklistPedido> pedidos, IReadOnlySet<string> assistentesPermitidas)
    {
        if (pedidos.Any(item => Domain.Comum.Texto.Limpo(item.Texto) is null))
        {
            return new Falha(Codigos.Validacao, "Informe o texto do item da checklist.");
        }

        foreach (var responsavel in pedidos.Select(item => item.Responsavel).OfType<ResponsavelPedido>())
        {
            if (!Enum.IsDefined(responsavel.Papel) || responsavel.Papel == PapelResponsavel.Equipe)
            {
                return new Falha(Codigos.Validacao, "Escolha o responsável do item.");
            }

            if (responsavel.Papel == PapelResponsavel.Assistente
                && responsavel.ReferenciaId is not null && !assistentesPermitidas.Contains(responsavel.ReferenciaId))
            {
                return new Falha(Codigos.Validacao, "Escolha uma assistente ativa da conta para o item.");
            }
        }

        return null;
    }

    /// <summary>Assistentes permitidas nos itens: as da tarefa mais as que já estão em algum item dela (SPEC-003 §6.8).</summary>
    private async Task<HashSet<string>> ReferenciasDosItensPermitidasAsync(Guid contaId, Tarefa tarefa, CancellationToken ct)
    {
        var permitidas = await ReferenciasPermitidasAsync(contaId, tarefa, ct);
        permitidas.UnionWith(await dados.ReferenciasDosItensAsync(tarefa.Id, ct));
        return permitidas;
    }
}
