using Microsoft.EntityFrameworkCore;
using Project.Application.Negocio;
using Project.Domain.Clientes;
using Project.Domain.Convidados;
using Project.Domain.Dinheiro;
using Project.Domain.Eventos;
using Project.Domain.Fornecedores;
using Project.Domain.Funil;
using Project.Domain.Modelos;
using Project.Domain.Perfil;
using Project.Domain.Tarefas;

namespace Project.Infrastructure.Persistencia;

public sealed class DadosEf(AppDbContext banco) : IDados
{
    public Task<PerfilAssessoria?> ObterPerfilAsync(Guid contaId, CancellationToken ct) =>
        banco.Perfis.FirstOrDefaultAsync(perfil => perfil.ContaId == contaId, ct);

    public async Task SalvarPerfilAsync(PerfilAssessoria perfil, CancellationToken ct)
    {
        if (banco.Entry(perfil).State == EntityState.Detached)
        {
            banco.Perfis.Add(perfil);
        }

        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloEvento>> ListarModelosAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = ModelosCompletos().AsNoTracking().Where(modelo => modelo.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(modelo => modelo.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(modelo => modelo.Nome).ToListAsync(ct);
    }

    public Task<ModeloEvento?> ObterModeloAsync(Guid contaId, Guid id, CancellationToken ct) =>
        ModelosCompletos().FirstOrDefaultAsync(modelo => modelo.Id == id && modelo.ContaId == contaId, ct);

    public async Task InserirModeloAsync(ModeloEvento modelo, CancellationToken ct)
    {
        banco.Modelos.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public Task AtualizarModeloAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task AcrescentarTarefasModeloAsync(IReadOnlyList<TarefaModelo> tarefas, CancellationToken ct)
    {
        if (tarefas.Count == 0)
        {
            return;
        }

        banco.Set<TarefaModelo>().AddRange(tarefas);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverModeloAsync(ModeloEvento modelo, CancellationToken ct)
    {
        banco.Modelos.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<EventoLinha>> ListarEventosAsync(Guid contaId, FiltroEventos filtro, CancellationToken ct)
    {
        var consulta = banco.Eventos.AsNoTracking().Where(evento => evento.ContaId == contaId);
        if (filtro.Situacao is SituacaoEvento situacao)
        {
            consulta = consulta.Where(evento => evento.Situacao == situacao);
        }

        if (!string.IsNullOrWhiteSpace(filtro.Nome))
        {
            var nome = filtro.Nome.Trim().ToLower();
            consulta = consulta.Where(evento => evento.Nome.ToLower().Contains(nome));
        }

        if (filtro.Tipo is TipoEvento tipo)
        {
            consulta = consulta.Where(evento => evento.Tipo == tipo);
        }

        if (filtro.De is not null || filtro.Ate is not null)
        {
            consulta = consulta.Where(evento => evento.Data != null);
            if (filtro.De is DateOnly de)
            {
                consulta = consulta.Where(evento => evento.Data >= de);
            }

            if (filtro.Ate is DateOnly ate)
            {
                consulta = consulta.Where(evento => evento.Data <= ate);
            }
        }

        if (!string.IsNullOrWhiteSpace(filtro.Tag))
        {
            var tag = filtro.Tag.Trim().ToLower();
            consulta = consulta.Where(evento => evento.Tags.Any(item => item.Nome.ToLower() == tag));
        }

        if (filtro.SoComRespostasPendentes)
        {
            // Mesmo critério do cartão da Hoje: convidado com situação Pendente (SPEC-074 §5.6).
            consulta = consulta.Where(evento => banco.Convidados.Any(convidado =>
                convidado.Situacao == SituacaoConvidado.Pendente
                && banco.Convites.Any(convite => convite.Id == convidado.ConviteId && convite.EventoId == evento.Id)));
        }

        var linhas = await consulta
            .OrderBy(evento => evento.Nome)
            .Select(evento => new EventoLinha(
                evento.Id,
                evento.Nome,
                evento.Situacao,
                evento.Tipo,
                evento.Data,
                evento.Tags.Select(tag => tag.Nome).ToList(),
                banco.Tarefas.Count(tarefa => tarefa.EventoId == evento.Id && tarefa.Situacao == SituacaoTarefa.Concluida),
                banco.Tarefas.Count(tarefa => tarefa.EventoId == evento.Id),
                banco.Convidados.Count(convidado =>
                    banco.Convites.Any(convite => convite.Id == convidado.ConviteId && convite.EventoId == evento.Id)
                    && convidado.Situacao == SituacaoConvidado.Confirmado),
                banco.Convidados.Count(convidado =>
                    banco.Convites.Any(convite => convite.Id == convidado.ConviteId && convite.EventoId == evento.Id)),
                banco.Oportunidades.Any(oportunidade =>
                    oportunidade.EventoId == evento.Id
                    && banco.ContratosFunil.Any(contrato => contrato.OportunidadeId == oportunidade.Id && contrato.Situacao != SituacaoContratoFunil.Cancelado)
                    && !banco.ContratosFunil.Any(contrato => contrato.OportunidadeId == oportunidade.Id && contrato.Situacao == SituacaoContratoFunil.Assinado)),
                evento.TipoOutro,
                banco.Convidados.Count(convidado =>
                    convidado.Situacao == SituacaoConvidado.Pendente
                    && banco.Convites.Any(convite => convite.Id == convidado.ConviteId && convite.EventoId == evento.Id))))
            .ToListAsync(ct);
        return linhas;
    }

    public Task<string?> OportunidadeComContratoPendenteAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        banco.Oportunidades.AsNoTracking()
            .Where(oportunidade => oportunidade.ContaId == contaId && oportunidade.EventoId == eventoId)
            .Where(oportunidade => banco.ContratosFunil.Any(contrato => contrato.OportunidadeId == oportunidade.Id && contrato.Situacao != SituacaoContratoFunil.Cancelado)
                && !banco.ContratosFunil.Any(contrato => contrato.OportunidadeId == oportunidade.Id && contrato.Situacao == SituacaoContratoFunil.Assinado))
            .Select(oportunidade => (string?)oportunidade.Nome)
            .FirstOrDefaultAsync(ct);

    public Task<Evento?> ObterEventoAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Eventos
            .Include(evento => evento.Tags)
            .Include(evento => evento.Servicos).ThenInclude(servico => servico.Contratos).ThenInclude(contrato => contrato.Parcelas)
            .Include(evento => evento.Servicos).ThenInclude(servico => servico.Subitens)
            .Include(evento => evento.Servicos).ThenInclude(servico => servico.Fornecedores)
            .FirstOrDefaultAsync(evento => evento.Id == id && evento.ContaId == contaId, ct);

    public Task<bool> EventoDaContaAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Eventos.AnyAsync(evento => evento.Id == id && evento.ContaId == contaId, ct);

    public async Task InserirEventoAsync(
        Evento evento,
        IReadOnlyList<Tarefa> tarefas,
        CompromissoAgenda? agenda,
        Cliente? clienteNovo,
        CancellationToken ct)
    {
        banco.Eventos.Add(evento);
        banco.Tarefas.AddRange(tarefas);
        if (agenda is not null)
        {
            banco.Compromissos.Add(agenda);
        }

        if (clienteNovo is not null)
        {
            banco.Clientes.Add(clienteNovo);
        }

        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarEventoAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task SubstituirTagsAsync(Evento evento, IReadOnlyList<string> nomes, CancellationToken ct)
    {
        evento.Tags.Clear();
        foreach (var nome in nomes)
        {
            var alvo = nome.ToLower();
            var tag = await banco.Tags.FirstOrDefaultAsync(item => item.ContaId == evento.ContaId && item.Nome.ToLower() == alvo, ct);
            if (tag is null)
            {
                tag = new TagConta { Id = Guid.NewGuid(), ContaId = evento.ContaId, Nome = nome };
                banco.Tags.Add(tag);
            }

            evento.Tags.Add(tag);
        }

        await banco.SaveChangesAsync(ct);
    }

    public async Task SincronizarAgendaAsync(Evento evento, CancellationToken ct)
    {
        var compromisso = await banco.Compromissos.FirstOrDefaultAsync(item => item.EventoId == evento.Id, ct);
        if (!evento.SalvarNaAgenda)
        {
            if (compromisso is not null)
            {
                banco.Compromissos.Remove(compromisso);
            }
        }
        else if (compromisso is null)
        {
            banco.Compromissos.Add(new CompromissoAgenda
            {
                Id = Guid.NewGuid(),
                ContaId = evento.ContaId,
                EventoId = evento.Id,
                Descricao = evento.Nome,
                Data = evento.Data,
                Hora = evento.Hora,
            });
        }
        else
        {
            compromisso.Descricao = evento.Nome;
            compromisso.Data = evento.Data;
            compromisso.Hora = evento.Hora;
        }

        await banco.SaveChangesAsync(ct);
    }

    public async Task AdicionarServicoAsync(ServicoEvento servico, CancellationToken ct)
    {
        banco.Set<ServicoEvento>().Add(servico);
        await banco.SaveChangesAsync(ct);
    }

    public Task<ServicoEvento?> ObterServicoEventoAsync(Guid contaId, Guid eventoId, Guid servicoId, CancellationToken ct) =>
        banco.Set<ServicoEvento>().AsNoTracking()
            .Include(servico => servico.Contratos).ThenInclude(contrato => contrato.Parcelas)
            .Include(servico => servico.Subitens)
            .Include(servico => servico.Fornecedores)
            .FirstOrDefaultAsync(
                servico => servico.Id == servicoId
                    && servico.EventoId == eventoId
                    && banco.Eventos.Any(evento => evento.Id == eventoId && evento.ContaId == contaId),
                ct);

    public async Task RemoverConteudoModeloAsync(ModeloEvento modelo, CancellationToken ct)
    {
        foreach (var tarefa in modelo.Tarefas)
        {
            foreach (var item in tarefa.Checklist.ToList())
            {
                banco.Entry(item).State = EntityState.Detached;
            }

            tarefa.Checklist.Clear();
        }

        var modeloId = modelo.Id;
        banco.Entry(modelo).State = EntityState.Detached;
        foreach (var servico in modelo.Servicos.ToList())
        {
            banco.Entry(servico).State = EntityState.Detached;
        }

        foreach (var tarefa in modelo.Tarefas.ToList())
        {
            banco.Entry(tarefa).State = EntityState.Detached;
        }

        foreach (var vinculo in modelo.Vinculos.ToList())
        {
            banco.Entry(vinculo).State = EntityState.Detached;
        }

        foreach (var etapa in modelo.Etapas.ToList())
        {
            banco.Entry(etapa).State = EntityState.Detached;
        }

        modelo.Etapas.Clear();
        modelo.Servicos.Clear();
        modelo.Tarefas.Clear();
        modelo.Vinculos.Clear();

        await banco.Set<ItemChecklistTarefaModelo>()
            .Where(item => banco.Set<TarefaModelo>().Any(tarefa => tarefa.Id == item.TarefaModeloId && tarefa.ModeloId == modeloId))
            .ExecuteDeleteAsync(ct);
        await banco.Set<TarefaModelo>().Where(tarefa => tarefa.ModeloId == modeloId).ExecuteDeleteAsync(ct);
        await banco.Set<ServicoModelo>().Where(servico => servico.ModeloId == modeloId).ExecuteDeleteAsync(ct);
        await banco.Set<EtapaModelo>().Where(etapa => etapa.ModeloId == modeloId).ExecuteDeleteAsync(ct);
        await banco.Set<VinculoModeloEvento>().Where(vinculo => vinculo.ModeloId == modeloId).ExecuteDeleteAsync(ct);
    }

    public async Task GravarModeloAtualizadoAsync(ModeloEvento modelo, CancellationToken ct)
    {
        await banco.Modelos
            .Where(item => item.Id == modelo.Id)
            .ExecuteUpdateAsync(
                atualizacao => atualizacao
                    .SetProperty(item => item.Nome, modelo.Nome)
                    .SetProperty(item => item.Tipo, modelo.Tipo)
                    .SetProperty(item => item.PermiteGerais, modelo.PermiteGerais)
                    .SetProperty(item => item.PermitePlanejamento, modelo.PermitePlanejamento)
                    .SetProperty(item => item.PermiteTarefas, modelo.PermiteTarefas)
                    .SetProperty(item => item.PermiteServicosFornecedores, modelo.PermiteServicosFornecedores)
                    .SetProperty(item => item.PermiteConvites, modelo.PermiteConvites),
                ct);

        if (modelo.Servicos.Count > 0)
        {
            banco.Set<ServicoModelo>().AddRange(modelo.Servicos);
        }

        if (modelo.Etapas.Count > 0)
        {
            banco.Set<EtapaModelo>().AddRange(modelo.Etapas);
        }

        if (modelo.Tarefas.Count > 0)
        {
            banco.Set<TarefaModelo>().AddRange(modelo.Tarefas);
        }

        if (modelo.Vinculos.Count > 0)
        {
            banco.Set<VinculoModeloEvento>().AddRange(modelo.Vinculos);
        }

        await banco.SaveChangesAsync(ct);
    }

    public async Task InserirFornecedorNoServicoAsync(FornecedorNoServico vinculo, CancellationToken ct)
    {
        banco.Set<FornecedorNoServico>().Add(vinculo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task SubstituirSubitensAsync(
        Guid servicoId,
        IReadOnlyList<SubitemServico> subitens,
        decimal? valorEstimado,
        CancellationToken ct)
    {
        await banco.Set<SubitemServico>().Where(item => item.ServicoId == servicoId).ExecuteDeleteAsync(ct);
        if (subitens.Count > 0)
        {
            banco.Set<SubitemServico>().AddRange(subitens);
        }

        await banco.Set<ServicoEvento>()
            .Where(servico => servico.Id == servicoId)
            .ExecuteUpdateAsync(atualizacao => atualizacao.SetProperty(servico => servico.ValorEstimado, valorEstimado), ct);
        if (subitens.Count > 0)
        {
            await banco.SaveChangesAsync(ct);
        }
    }

    public async Task GarantirContratoFornecedorAsync(Guid servicoId, Guid vinculoId, CancellationToken ct)
    {
        if (await banco.Set<ContratoFornecedor>().AnyAsync(item => item.VinculoId == vinculoId, ct))
        {
            return;
        }

        banco.Set<ContratoFornecedor>().Add(new ContratoFornecedor { Id = Guid.NewGuid(), ServicoId = servicoId, VinculoId = vinculoId });
        await banco.SaveChangesAsync(ct);
    }

    public async Task RecalcularContratadoAsync(Guid servicoId, CancellationToken ct)
    {
        var valores = await banco.Set<FornecedorNoServico>()
            .Where(vinculo => vinculo.ServicoId == servicoId && vinculo.Etapa == EtapaNegociacao.Contratado)
            .Select(vinculo => vinculo.ValorOrcamento ?? 0m)
            .ToListAsync(ct);
        decimal? total = valores.Count > 0 ? valores.Sum() : null;
        await banco.Set<ServicoEvento>()
            .Where(servico => servico.Id == servicoId)
            .ExecuteUpdateAsync(
                atualizacao => atualizacao
                    .SetProperty(servico => servico.Contratado, valores.Count > 0)
                    .SetProperty(servico => servico.ValorContratado, total),
                ct);
    }

    public Task RemoverFornecedorDoServicoAsync(Guid vinculoId, CancellationToken ct) =>
        banco.Set<FornecedorNoServico>().Where(vinculo => vinculo.Id == vinculoId).ExecuteDeleteAsync(ct);

    public Task RemoverServicoAsync(Guid servicoId, CancellationToken ct) =>
        banco.Set<ServicoEvento>().Where(servico => servico.Id == servicoId).ExecuteDeleteAsync(ct);

    public async Task GravarContratoAssinadoAsync(Guid vinculoId, Guid? arquivoId, string? nome, string? tipoConteudo, string? enviadoPor, DateOnly? enviadoEm, CancellationToken ct)
    {
        await banco.Set<ContratoFornecedor>()
            .Where(item => item.VinculoId == vinculoId)
            .ExecuteUpdateAsync(
                atualizacao => atualizacao
                    .SetProperty(item => item.ContratoAssinadoArquivoId, arquivoId)
                    .SetProperty(item => item.ContratoAssinadoNome, nome)
                    .SetProperty(item => item.ContratoAssinadoTipoConteudo, tipoConteudo)
                    .SetProperty(item => item.ContratoAssinadoEnviadoPor, enviadoPor)
                    .SetProperty(item => item.ContratoAssinadoEnviadoEm, enviadoEm),
                ct);

        // ExecuteUpdate não passa pelo rastreador: a leitura seguinte do evento precisa vir do banco.
        banco.ChangeTracker.Clear();
    }

    public Task AtualizarEtapaNegociacaoAsync(
        Guid vinculoId,
        EtapaNegociacao etapa,
        decimal? valorOrcamento,
        CancellationToken ct) =>
        banco.Set<FornecedorNoServico>()
            .Where(vinculo => vinculo.Id == vinculoId)
            .ExecuteUpdateAsync(
                atualizacao => atualizacao
                    .SetProperty(vinculo => vinculo.Etapa, etapa)
                    .SetProperty(vinculo => vinculo.ValorOrcamento, valorOrcamento),
                ct);

    public async Task<IReadOnlyList<Tarefa>> ListarTarefasAsync(Guid contaId, Guid? eventoId, CancellationToken ct)
    {
        var consulta = banco.Tarefas.AsNoTracking().AsSplitQuery()
            .Include(tarefa => tarefa.Responsaveis)
            .Include(tarefa => tarefa.Checklist)
            .Include(tarefa => tarefa.Comentarios)
            .Include(tarefa => tarefa.Anexos)
            .Where(tarefa => tarefa.ContaId == contaId);
        if (eventoId is Guid id)
        {
            consulta = consulta.Where(tarefa => tarefa.EventoId == id);
        }

        return await consulta.OrderBy(tarefa => tarefa.Prazo).ThenBy(tarefa => tarefa.Titulo).ToListAsync(ct);
    }

    public async Task<IReadOnlyList<Tarefa>> ListarTarefasDoPeriodoAsync(
        Guid contaId,
        PeriodoTarefa periodo,
        DateOnly hoje,
        IReadOnlyCollection<Guid>? eventosLiberados,
        CancellationToken ct)
    {
        var consulta = banco.Tarefas.AsNoTracking().AsSplitQuery()
            .Include(tarefa => tarefa.Responsaveis)
            .Include(tarefa => tarefa.Checklist)
            .Include(tarefa => tarefa.Comentarios)
            .Include(tarefa => tarefa.Anexos)
            .Where(tarefa => tarefa.ContaId == contaId)
            .Where(RegrasPeriodoTarefa.Filtro(periodo, hoje))
            .Where(tarefa => banco.Eventos.Any(evento => evento.Id == tarefa.EventoId && evento.Situacao == SituacaoEvento.EmAndamento));
        if (eventosLiberados is not null)
        {
            consulta = consulta.Where(tarefa => eventosLiberados.Contains(tarefa.EventoId));
        }

        return await consulta.OrderBy(tarefa => tarefa.Prazo).ThenBy(tarefa => tarefa.Titulo).ToListAsync(ct);
    }

    public Task<Tarefa?> ObterTarefaAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Tarefas.FirstOrDefaultAsync(tarefa => tarefa.Id == id && tarefa.ContaId == contaId, ct);

    public async Task<IReadOnlyList<Guid>> IdsAssistentesAtivasAsync(Guid contaId, CancellationToken ct) =>
        await banco.Membros.AsNoTracking()
            .Where(item => item.ContaId == contaId && item.Tipo == Project.Domain.Equipe.TipoMembro.Membro && item.Situacao == Project.Domain.Equipe.SituacaoMembro.Ativa)
            .Select(item => item.Id)
            .ToListAsync(ct);

    public async Task SubstituirResponsaveisTarefaFunilAsync(Guid tarefaId, IReadOnlyList<ResponsavelTarefaFunil> responsaveis, CancellationToken ct)
    {
        if (responsaveis.Count == 0)
        {
            return;
        }

        await banco.Set<ResponsavelTarefaFunil>().Where(item => item.TarefaFunilId == tarefaId).ExecuteDeleteAsync(ct);
        banco.Set<ResponsavelTarefaFunil>().AddRange(responsaveis);
        await banco.SaveChangesAsync(ct);
    }

    public async Task SubstituirResponsaveisAsync(Guid tarefaId, IReadOnlyList<ResponsavelTarefa> responsaveis, CancellationToken ct)
    {
        await banco.Set<ResponsavelTarefa>().Where(item => item.TarefaId == tarefaId).ExecuteDeleteAsync(ct);
        if (responsaveis.Count > 0)
        {
            banco.Set<ResponsavelTarefa>().AddRange(responsaveis);
        }
    }

    public async Task SubstituirChecklistAsync(Guid tarefaId, IReadOnlyList<ItemChecklistTarefa> itens, CancellationToken ct)
    {
        await banco.Set<ItemChecklistTarefa>().Where(item => item.TarefaId == tarefaId).ExecuteDeleteAsync(ct);
        if (itens.Count > 0)
        {
            banco.Set<ItemChecklistTarefa>().AddRange(itens);
        }
    }

    public async Task<bool> MarcarItemChecklistAsync(Guid tarefaId, Guid itemId, bool feito, bool cancelado, CancellationToken ct) =>
        await banco.Set<ItemChecklistTarefa>()
            .Where(item => item.Id == itemId && item.TarefaId == tarefaId)
            .ExecuteUpdateAsync(
                set => set.SetProperty(item => item.Feito, feito).SetProperty(item => item.Cancelado, cancelado),
                ct) > 0;

    public async Task<IReadOnlyList<string>> ReferenciasDosItensAsync(Guid tarefaId, CancellationToken ct) =>
        await banco.Set<ItemChecklistTarefa>().AsNoTracking()
            .Where(item => item.TarefaId == tarefaId && item.ResponsavelReferenciaId != null)
            .Select(item => item.ResponsavelReferenciaId!)
            .ToListAsync(ct);

    public async Task<(IReadOnlyList<PapelResponsavel> Responsaveis, IReadOnlyList<PapelResponsavel> Itens)> PapeisDaTarefaAsync(Guid tarefaId, CancellationToken ct)
    {
        var responsaveis = await banco.Set<ResponsavelTarefa>().AsNoTracking()
            .Where(item => item.TarefaId == tarefaId)
            .Select(item => item.Papel)
            .ToListAsync(ct);
        var itens = await banco.Set<ItemChecklistTarefa>().AsNoTracking()
            .Where(item => item.TarefaId == tarefaId && item.ResponsavelPapel != null)
            .Select(item => item.ResponsavelPapel!.Value)
            .ToListAsync(ct);
        return (responsaveis, itens);
    }

    public async Task MoverPrazosDosItensAsync(Guid contaId, Guid eventoId, int dias, CancellationToken ct)
    {
        var itens = await banco.Set<ItemChecklistTarefa>()
            .Where(item => item.Prazo != null && !item.Feito && !item.Cancelado
                && banco.Tarefas.Any(tarefa => tarefa.Id == item.TarefaId
                    && tarefa.ContaId == contaId
                    && tarefa.EventoId == eventoId
                    && tarefa.Situacao != SituacaoTarefa.Concluida))
            .ToListAsync(ct);
        foreach (var item in itens)
        {
            item.DeslocarPrazo(dias);
        }

        await banco.SaveChangesAsync(ct);
    }

    public async Task RecalcularPrazosRelativosAsync(Guid contaId, Guid eventoId, DateOnly? dataEvento, CancellationToken ct)
    {
        var tarefas = await banco.Tarefas
            .Include(tarefa => tarefa.Checklist)
            .Where(tarefa => tarefa.ContaId == contaId && tarefa.EventoId == eventoId
                && (tarefa.PrazoRelativo != null || tarefa.Checklist.Any(item => item.PrazoRelativo != null)))
            .ToListAsync(ct);
        foreach (var tarefa in tarefas)
        {
            PrazosRelativos.Recalcular(tarefa, dataEvento);
        }

        await banco.SaveChangesAsync(ct);
    }

    public async Task InserirAnexoTarefaAsync(AnexoTarefa anexo, CancellationToken ct)
    {
        banco.Set<AnexoTarefa>().Add(anexo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<Guid?> RemoverAnexoTarefaAsync(Guid tarefaId, Guid anexoId, CancellationToken ct)
    {
        var anexo = await banco.Set<AnexoTarefa>().FirstOrDefaultAsync(item => item.Id == anexoId && item.TarefaId == tarefaId, ct);
        if (anexo is null)
        {
            return null;
        }

        banco.Set<AnexoTarefa>().Remove(anexo);
        await banco.SaveChangesAsync(ct);
        return anexo.ArquivoId;
    }

    public async Task InserirComentarioAsync(ComentarioTarefa comentario, CancellationToken ct)
    {
        banco.Set<ComentarioTarefa>().Add(comentario);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyDictionary<Guid, ContextoEvento>> ContextosEventoAsync(
        Guid contaId,
        IReadOnlyCollection<Guid> eventoIds,
        CancellationToken ct)
    {
        if (eventoIds.Count == 0)
        {
            return new Dictionary<Guid, ContextoEvento>();
        }

        var eventos = await banco.Eventos.AsNoTracking()
            .Include(evento => evento.Tags)
            .Where(evento => evento.ContaId == contaId && eventoIds.Contains(evento.Id))
            .ToListAsync(ct);
        return eventos.ToDictionary(
            evento => evento.Id,
            evento => new ContextoEvento(
                evento.Nome,
                evento.Situacao,
                evento.CriadoEm,
                evento.Tags.Select(tag => tag.Nome).ToArray()));
    }

    public async Task<IReadOnlyDictionary<Guid, string>> NomesDeServicosAsync(
        Guid contaId,
        IReadOnlyCollection<Guid> servicoIds,
        CancellationToken ct)
    {
        if (servicoIds.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        var servicos = await banco.Set<ServicoEvento>().AsNoTracking()
            .Where(servico => servicoIds.Contains(servico.Id)
                && banco.Eventos.Any(evento => evento.Id == servico.EventoId && evento.ContaId == contaId))
            .Select(servico => new { servico.Id, servico.Nome })
            .ToListAsync(ct);
        return servicos.ToDictionary(servico => servico.Id, servico => servico.Nome);
    }

    public async Task<IReadOnlyDictionary<Guid, string>> NomesDeEtapasAsync(
        Guid contaId,
        IReadOnlyCollection<Guid> etapaIds,
        CancellationToken ct)
    {
        if (etapaIds.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        var etapas = await banco.Set<EtapaEvento>().AsNoTracking()
            .Where(etapa => etapa.ContaId == contaId && etapaIds.Contains(etapa.Id))
            .Select(etapa => new { etapa.Id, etapa.Nome })
            .ToListAsync(ct);
        return etapas.ToDictionary(etapa => etapa.Id, etapa => etapa.Nome);
    }

    public async Task<IReadOnlyList<EtapaEvento>> ListarEtapasEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        await banco.Set<EtapaEvento>().AsNoTracking()
            .Where(etapa => etapa.ContaId == contaId && etapa.EventoId == eventoId)
            .OrderBy(etapa => etapa.Ordem).ThenBy(etapa => etapa.Nome)
            .ToListAsync(ct);

    public Task<EtapaEvento?> ObterEtapaEventoAsync(Guid contaId, Guid eventoId, Guid etapaId, CancellationToken ct) =>
        banco.Set<EtapaEvento>().FirstOrDefaultAsync(
            etapa => etapa.Id == etapaId && etapa.EventoId == eventoId && etapa.ContaId == contaId,
            ct);

    public async Task InserirEtapaEventoAsync(EtapaEvento etapa, CancellationToken ct)
    {
        banco.Set<EtapaEvento>().Add(etapa);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarEtapaEventoAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverEtapaEventoAsync(Guid etapaId, CancellationToken ct)
    {
        // As tarefas ficam sem grupo antes de a etapa sair; a FK (SET NULL) cobre o que escapar daqui.
        await banco.Tarefas
            .Where(tarefa => tarefa.EtapaEventoId == etapaId)
            .ExecuteUpdateAsync(atualizacao => atualizacao.SetProperty(tarefa => tarefa.EtapaEventoId, (Guid?)null), ct);
        await banco.Set<EtapaEvento>().Where(etapa => etapa.Id == etapaId).ExecuteDeleteAsync(ct);
    }

    public Task ConcluirTarefasLigadasAsync(Guid contaId, Guid servicoId, CancellationToken ct)
    {
        // ExecuteUpdate não passa pelo SaveChanges: a data de conclusão (SPEC-082 §12.2) vai junto aqui.
        var agora = Project.Application.Comum.Relogio.Agora;
        return banco.Tarefas
            .Where(tarefa => tarefa.ContaId == contaId
                && tarefa.ServicoEventoId == servicoId
                && tarefa.Situacao != SituacaoTarefa.Concluida)
            .ExecuteUpdateAsync(
                atualizacao => atualizacao
                    .SetProperty(tarefa => tarefa.Situacao, SituacaoTarefa.Concluida)
                    .SetProperty(tarefa => tarefa.ConcluidaEm, agora),
                ct);
    }

    public async Task InserirTarefaAsync(Tarefa tarefa, CancellationToken ct)
    {
        banco.Tarefas.Add(tarefa);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarTarefaAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task AcrescentarTarefasEServicosAsync(
        IReadOnlyList<Tarefa> tarefas,
        IReadOnlyList<ServicoEvento> servicos,
        CancellationToken ct,
        IReadOnlyList<EtapaEvento>? etapas = null)
    {
        if (tarefas.Count > 0)
        {
            banco.Tarefas.AddRange(tarefas);
        }

        if (servicos.Count > 0)
        {
            banco.Set<ServicoEvento>().AddRange(servicos);
        }

        if (etapas is { Count: > 0 })
        {
            banco.Set<EtapaEvento>().AddRange(etapas);
        }

        if (tarefas.Count > 0 || servicos.Count > 0 || etapas is { Count: > 0 })
        {
            await banco.SaveChangesAsync(ct);
        }
    }

    public async Task<string?> NomeDoEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        await banco.Eventos.AsNoTracking()
            .Where(evento => evento.Id == eventoId && evento.ContaId == contaId)
            .Select(evento => evento.Nome)
            .FirstOrDefaultAsync(ct);

    public async Task<IReadOnlyList<Cliente>> ListarClientesAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = banco.Clientes.AsNoTracking().Where(cliente => cliente.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(cliente => cliente.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(cliente => cliente.Nome).ToListAsync(ct);
    }

    public Task<Cliente?> ObterClienteAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Clientes.FirstOrDefaultAsync(cliente => cliente.Id == id && cliente.ContaId == contaId, ct);

    public async Task InserirClienteAsync(Cliente cliente, CancellationToken ct)
    {
        banco.Clientes.Add(cliente);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarClienteAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverClienteAsync(Guid contaId, Cliente cliente, CancellationToken ct)
    {
        // Um SaveChanges só: soltar as oportunidades e apagar o cliente valem juntos ou nada.
        var oportunidades = await banco.Oportunidades
            .Where(item => item.ContaId == contaId && item.ClienteId == cliente.Id)
            .ToListAsync(ct);
        foreach (var oportunidade in oportunidades)
        {
            oportunidade.ClienteId = null;
        }

        banco.Clientes.Remove(cliente);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<(Guid Id, string Nome)>> EventosDoClienteAsync(Guid contaId, Guid clienteId, CancellationToken ct)
    {
        var eventos = await banco.Vinculos.AsNoTracking()
            .Where(vinculo => vinculo.ClienteId == clienteId)
            .Join(
                banco.Eventos.AsNoTracking().Where(evento => evento.ContaId == contaId),
                vinculo => vinculo.EventoId,
                evento => evento.Id,
                (_, evento) => new { evento.Id, evento.Nome })
            .OrderBy(evento => evento.Nome)
            .ToListAsync(ct);
        return eventos.Select(evento => (evento.Id, evento.Nome)).ToArray();
    }

    public async Task<IReadOnlyList<Cliente>> ClientesDoEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        await banco.Vinculos.AsNoTracking()
            .Where(vinculo => vinculo.EventoId == eventoId)
            .Join(
                banco.Clientes.AsNoTracking().Where(cliente => cliente.ContaId == contaId),
                vinculo => vinculo.ClienteId,
                cliente => cliente.Id,
                (_, cliente) => cliente)
            .OrderBy(cliente => cliente.Nome)
            .ToListAsync(ct);

    public async Task<bool> VincularAsync(Guid contaId, Guid clienteId, Guid eventoId, CancellationToken ct)
    {
        var clienteOk = await banco.Clientes.AnyAsync(cliente => cliente.Id == clienteId && cliente.ContaId == contaId, ct);
        var eventoOk = await banco.Eventos.AnyAsync(evento => evento.Id == eventoId && evento.ContaId == contaId, ct);
        if (!clienteOk || !eventoOk)
        {
            return false;
        }

        var existe = await banco.Vinculos.AnyAsync(vinculo => vinculo.ClienteId == clienteId && vinculo.EventoId == eventoId, ct);
        if (!existe)
        {
            banco.Vinculos.Add(new VinculoCliente { ClienteId = clienteId, EventoId = eventoId });
            await banco.SaveChangesAsync(ct);
        }

        return true;
    }

    public async Task<bool> DesvincularAsync(Guid contaId, Guid clienteId, Guid eventoId, CancellationToken ct)
    {
        var clienteOk = await banco.Clientes.AnyAsync(cliente => cliente.Id == clienteId && cliente.ContaId == contaId, ct);
        var eventoOk = await banco.Eventos.AnyAsync(evento => evento.Id == eventoId && evento.ContaId == contaId, ct);
        if (!clienteOk || !eventoOk)
        {
            return false;
        }

        var vinculo = await banco.Vinculos.FirstOrDefaultAsync(item => item.ClienteId == clienteId && item.EventoId == eventoId, ct);
        if (vinculo is not null)
        {
            banco.Vinculos.Remove(vinculo);
            await banco.SaveChangesAsync(ct);
        }

        return true;
    }

    public async Task<IReadOnlyList<Convite>> ListarConvitesAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        await banco.Convites.AsNoTracking().Include(convite => convite.Convidados)
            .Where(convite => convite.ContaId == contaId && convite.EventoId == eventoId)
            .OrderBy(convite => convite.Nome)
            .ToListAsync(ct);

    public Task<Convite?> ObterConviteAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Convites.Include(convite => convite.Convidados)
            .FirstOrDefaultAsync(convite => convite.Id == id && convite.ContaId == contaId, ct);

    public Task<Convite?> ObterConvitePorTokenAsync(string token, CancellationToken ct) =>
        banco.Convites.Include(convite => convite.Convidados)
            .FirstOrDefaultAsync(convite => convite.Token == token, ct);

    public Task<bool> EventoEmAndamentoAsync(Guid eventoId, CancellationToken ct) =>
        banco.Eventos.AnyAsync(evento => evento.Id == eventoId && evento.Situacao == SituacaoEvento.EmAndamento, ct);

    public Task<DateOnly?> PrazoRsvpDoEventoAsync(Guid eventoId, CancellationToken ct) =>
        banco.Eventos.Where(evento => evento.Id == eventoId).Select(evento => evento.PrazoRsvp).FirstOrDefaultAsync(ct);

    public async Task<IReadOnlyList<PresencaLeitura>> ListarPresencasAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        await (from presenca in banco.PresencasEvento.AsNoTracking()
               join convite in banco.Convites.AsNoTracking() on presenca.ConviteId equals convite.Id
               join convidado in banco.Convidados.AsNoTracking() on presenca.ConvidadoId equals convidado.Id
               where presenca.EventoId == eventoId && convite.ContaId == contaId
               orderby presenca.ConfirmadoEm, convidado.Nome
               select new PresencaLeitura(presenca.Id, convite.Id, convite.Nome, convidado.Id, convidado.Nome, presenca.ConfirmadoEm, presenca.CompareceuEm))
            .ToListAsync(ct);

    public async Task InserirConvitesAsync(IReadOnlyList<Convite> convites, CancellationToken ct)
    {
        banco.Convites.AddRange(convites);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarConvitesAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public Task IncluirConvidadoAsync(Convidado convidado, CancellationToken ct)
    {
        banco.Convidados.Add(convidado);
        return Task.CompletedTask;
    }

    public async Task RemoverConvidadoAsync(Convidado convidado, CancellationToken ct)
    {
        banco.Convidados.Remove(convidado);
        await banco.SaveChangesAsync(ct);
    }

    public Task<Convidado?> ObterConvidadoAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Convidados.FirstOrDefaultAsync(
            convidado => convidado.Id == id && banco.Convites.Any(convite => convite.Id == convidado.ConviteId && convite.ContaId == contaId),
            ct);

    private static Guid[]? Ids(IReadOnlySet<Guid>? liberados) => liberados?.ToArray();

    public async Task<IReadOnlyList<ContagemSituacao>> ContarEventosAsync(Guid contaId, CancellationToken ct, IReadOnlySet<Guid>? liberados = null) =>
        await banco.Eventos.AsNoTracking()
            .Where(evento => evento.ContaId == contaId && (Ids(liberados) == null || Ids(liberados)!.Contains(evento.Id)))
            .GroupBy(evento => evento.Situacao)
            .Select(grupo => new ContagemSituacao(grupo.Key, grupo.Count()))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<EventoAndamento>> ListarEmAndamentoAsync(Guid contaId, CancellationToken ct) =>
        await banco.Eventos.AsNoTracking()
            .Where(evento => evento.ContaId == contaId && evento.Situacao == SituacaoEvento.EmAndamento)
            .OrderBy(evento => evento.Nome)
            .Select(evento => new EventoAndamento(evento.Id, evento.Nome, evento.Data))
            .ToListAsync(ct);

    public Task<DateOnly?> DataDoEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        banco.Eventos.AsNoTracking()
            .Where(evento => evento.Id == eventoId && evento.ContaId == contaId)
            .Select(evento => evento.Data)
            .FirstOrDefaultAsync(ct);

    public async Task<SituacaoEvento?> SituacaoDoEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct)
    {
        var situacao = await banco.Eventos.AsNoTracking()
            .Where(evento => evento.Id == eventoId && evento.ContaId == contaId)
            .Select(evento => (SituacaoEvento?)evento.Situacao)
            .FirstOrDefaultAsync(ct);
        return situacao;
    }

    public async Task<IReadOnlyList<ContagemMes>> ContarEventosPorMesAsync(Guid contaId, int ano, CancellationToken ct, IReadOnlySet<Guid>? liberados = null) =>
        await banco.Eventos.AsNoTracking()
            .Where(evento => evento.ContaId == contaId && (Ids(liberados) == null || Ids(liberados)!.Contains(evento.Id)) && evento.Data != null && evento.Data.Value.Year == ano)
            .GroupBy(evento => evento.Data!.Value.Month)
            .Select(grupo => new ContagemMes(grupo.Key, grupo.Count()))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<ParticipacaoNome>> ParticipacaoOrcamentoConcluidosAsync(Guid contaId, CancellationToken ct, IReadOnlySet<Guid>? liberados = null) =>
        await banco.Set<ServicoEvento>().AsNoTracking()
            .Where(servico =>
                banco.Eventos.Any(evento =>
                    evento.Id == servico.EventoId
                    && evento.ContaId == contaId
                    && (Ids(liberados) == null || Ids(liberados)!.Contains(evento.Id))
                    && evento.Situacao == SituacaoEvento.Concluido)
                && servico.ValorContratado != null
                && servico.ValorContratado > 0)
            .GroupBy(servico => servico.Nome)
            .Select(grupo => new ParticipacaoNome(grupo.Key, grupo.Sum(servico => servico.ValorContratado!.Value)))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<ContagemNome>> ContarFornecedoresContratadosAsync(Guid contaId, CancellationToken ct, IReadOnlySet<Guid>? liberados = null)
    {
        var linhas = await (
            from vinculo in banco.Set<FornecedorNoServico>().AsNoTracking()
            join servico in banco.Set<ServicoEvento>().AsNoTracking() on vinculo.ServicoId equals servico.Id
            join evento in banco.Eventos.AsNoTracking() on servico.EventoId equals evento.Id
            join fornecedor in banco.Fornecedores.AsNoTracking() on vinculo.FornecedorId equals fornecedor.Id
            where evento.ContaId == contaId
                && (Ids(liberados) == null || Ids(liberados)!.Contains(evento.Id))
                && fornecedor.ContaId == contaId
                && vinculo.Etapa == EtapaNegociacao.Contratado
            group vinculo by fornecedor.Nome into grupo
            select new ContagemNome(grupo.Key, grupo.Count())).ToListAsync(ct);
        return linhas;
    }

    public async Task<IReadOnlyList<ContagemNome>> ContarServicosUtilizadosAsync(Guid contaId, CancellationToken ct, IReadOnlySet<Guid>? liberados = null) =>
        await banco.Set<ServicoEvento>().AsNoTracking()
            .Where(servico => banco.Eventos.Any(evento => evento.Id == servico.EventoId && evento.ContaId == contaId && (Ids(liberados) == null || Ids(liberados)!.Contains(evento.Id))))
            .GroupBy(servico => servico.Nome)
            .Select(grupo => new ContagemNome(grupo.Key, grupo.Count()))
            .ToListAsync(ct);

    public Task<int> ContarTarefasNaSemanaAsync(Guid contaId, DateOnly inicio, DateOnly fim, CancellationToken ct, IReadOnlySet<Guid>? liberados = null) =>
        banco.Tarefas.AsNoTracking()
            .CountAsync(
                tarefa => tarefa.ContaId == contaId
                    && (Ids(liberados) == null || Ids(liberados)!.Contains(tarefa.EventoId))
                    && tarefa.Prazo != null
                    && tarefa.Prazo >= inicio
                    && tarefa.Prazo <= fim,
                ct);

    public async Task<IReadOnlyList<ModeloBriefing>> ListarBriefingsAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = BriefingsCompletos().AsNoTracking().Where(modelo => modelo.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(modelo => modelo.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(modelo => modelo.Nome).ToListAsync(ct);
    }

    public Task<ModeloBriefing?> ObterBriefingAsync(Guid contaId, Guid id, CancellationToken ct) =>
        BriefingsCompletos().FirstOrDefaultAsync(modelo => modelo.Id == id && modelo.ContaId == contaId, ct);

    public async Task InserirBriefingAsync(ModeloBriefing modelo, CancellationToken ct)
    {
        banco.ModelosBriefing.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarBriefingAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverBriefingAsync(ModeloBriefing modelo, CancellationToken ct)
    {
        // O vínculo com o modelo de evento não tem FK (BibliotecaId aponta para quatro tabelas): sai junto (SPEC-062 Fase 3).
        await banco.Set<VinculoModeloEvento>().Where(vinculo => vinculo.Tipo == TipoVinculoModelo.Briefing && vinculo.BibliotecaId == modelo.Id).ExecuteDeleteAsync(ct);
        banco.ModelosBriefing.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloRoteiro>> ListarRoteirosAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = RoteirosCompletos().AsNoTracking().Where(modelo => modelo.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(modelo => modelo.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(modelo => modelo.Nome).ToListAsync(ct);
    }

    public Task<ModeloRoteiro?> ObterRoteiroAsync(Guid contaId, Guid id, CancellationToken ct) =>
        RoteirosCompletos().FirstOrDefaultAsync(modelo => modelo.Id == id && modelo.ContaId == contaId, ct);

    public async Task InserirRoteiroAsync(ModeloRoteiro modelo, CancellationToken ct)
    {
        banco.ModelosRoteiro.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarRoteiroAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverRoteiroAsync(ModeloRoteiro modelo, CancellationToken ct)
    {
        // O vínculo com o modelo de evento não tem FK (BibliotecaId aponta para quatro tabelas): sai junto (SPEC-062 Fase 3).
        await banco.Set<VinculoModeloEvento>().Where(vinculo => vinculo.Tipo == TipoVinculoModelo.Roteiro && vinculo.BibliotecaId == modelo.Id).ExecuteDeleteAsync(ct);
        banco.ModelosRoteiro.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloCronograma>> ListarCronogramasAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = CronogramasCompletos().AsNoTracking().Where(modelo => modelo.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(modelo => modelo.Titulo.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(modelo => modelo.Titulo).ToListAsync(ct);
    }

    public Task<ModeloCronograma?> ObterCronogramaAsync(Guid contaId, Guid id, CancellationToken ct) =>
        CronogramasCompletos().FirstOrDefaultAsync(modelo => modelo.Id == id && modelo.ContaId == contaId, ct);

    public async Task InserirCronogramaAsync(ModeloCronograma modelo, CancellationToken ct)
    {
        banco.ModelosCronograma.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarCronogramaAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverCronogramaAsync(ModeloCronograma modelo, CancellationToken ct)
    {
        banco.ModelosCronograma.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloInspiracao>> ListarInspiracoesAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = InspiracoesCompletas().AsNoTracking().Where(modelo => modelo.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(modelo => modelo.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(modelo => modelo.Nome).ToListAsync(ct);
    }

    public Task<ModeloInspiracao?> ObterInspiracaoAsync(Guid contaId, Guid id, CancellationToken ct) =>
        InspiracoesCompletas().FirstOrDefaultAsync(modelo => modelo.Id == id && modelo.ContaId == contaId, ct);

    public async Task InserirInspiracaoAsync(ModeloInspiracao modelo, CancellationToken ct)
    {
        banco.ModelosInspiracao.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarInspiracaoAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverInspiracaoAsync(ModeloInspiracao modelo, CancellationToken ct)
    {
        // O vínculo com o modelo de evento não tem FK (BibliotecaId aponta para quatro tabelas): sai junto (SPEC-062 Fase 3).
        await banco.Set<VinculoModeloEvento>().Where(vinculo => vinculo.Tipo == TipoVinculoModelo.Inspiracao && vinculo.BibliotecaId == modelo.Id).ExecuteDeleteAsync(ct);
        banco.ModelosInspiracao.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloMensagem>> ListarMensagensAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = banco.ModelosMensagem.AsNoTracking().Where(modelo => modelo.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(modelo => modelo.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(modelo => modelo.Nome).ToListAsync(ct);
    }

    public Task<ModeloMensagem?> ObterMensagemAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.ModelosMensagem.FirstOrDefaultAsync(modelo => modelo.Id == id && modelo.ContaId == contaId, ct);

    public async Task InserirMensagemAsync(ModeloMensagem modelo, CancellationToken ct)
    {
        banco.ModelosMensagem.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarMensagemAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverMensagemAsync(ModeloMensagem modelo, CancellationToken ct)
    {
        // O vínculo com o modelo de evento não tem FK (BibliotecaId aponta para quatro tabelas): sai junto (SPEC-062 Fase 3).
        await banco.Set<VinculoModeloEvento>().Where(vinculo => vinculo.Tipo == TipoVinculoModelo.Mensagem && vinculo.BibliotecaId == modelo.Id).ExecuteDeleteAsync(ct);
        banco.ModelosMensagem.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ServicoConta>> ListarServicosContaAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = banco.ServicosConta.AsNoTracking().Where(servico => servico.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(servico => servico.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(servico => servico.Nome).ToListAsync(ct);
    }

    public Task<ServicoConta?> ObterServicoContaAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.ServicosConta.FirstOrDefaultAsync(servico => servico.Id == id && servico.ContaId == contaId, ct);

    public Task<ServicoConta?> ObterServicoContaPorNomeAsync(Guid contaId, string nome, CancellationToken ct)
    {
        var alvo = nome.ToLower();
        return banco.ServicosConta.FirstOrDefaultAsync(
            servico => servico.ContaId == contaId && servico.Nome.ToLower() == alvo,
            ct);
    }

    public async Task InserirServicoContaAsync(ServicoConta servico, CancellationToken ct)
    {
        banco.ServicosConta.Add(servico);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverServicoContaAsync(ServicoConta servico, CancellationToken ct)
    {
        banco.ServicosConta.Remove(servico);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<Fornecedor>> ListarFornecedoresAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var consulta = FornecedoresCompletos().AsNoTracking().Where(fornecedor => fornecedor.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var termo = nome.Trim().ToLower();
            consulta = consulta.Where(fornecedor => fornecedor.Nome.ToLower().Contains(termo));
        }

        return await consulta.OrderBy(fornecedor => fornecedor.Nome).ToListAsync(ct);
    }

    public Task<Fornecedor?> ObterFornecedorAsync(Guid contaId, Guid id, CancellationToken ct) =>
        FornecedoresCompletos().FirstOrDefaultAsync(fornecedor => fornecedor.Id == id && fornecedor.ContaId == contaId, ct);

    public async Task InserirFornecedorAsync(Fornecedor fornecedor, CancellationToken ct)
    {
        banco.Fornecedores.Add(fornecedor);
        await banco.SaveChangesAsync(ct);
    }

    public async Task InserirFornecedoresAsync(IReadOnlyList<Fornecedor> fornecedores, CancellationToken ct)
    {
        banco.Fornecedores.AddRange(fornecedores);
        await banco.SaveChangesAsync(ct);
    }

    public Task SalvarFornecedorAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task RemoverFornecedorAsync(Fornecedor fornecedor, CancellationToken ct)
    {
        banco.Fornecedores.Remove(fornecedor);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyDictionary<Guid, string>> NomesServicosContaAsync(Guid contaId, IEnumerable<Guid> ids, CancellationToken ct)
    {
        var lista = ids.Distinct().ToArray();
        if (lista.Length == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await banco.ServicosConta.AsNoTracking()
            .Where(servico => servico.ContaId == contaId && lista.Contains(servico.Id))
            .ToDictionaryAsync(servico => servico.Id, servico => servico.Nome, ct);
    }

    public async Task<IReadOnlyDictionary<Guid, string>> NomesFornecedoresAsync(Guid contaId, IEnumerable<Guid> ids, CancellationToken ct)
    {
        var lista = ids.Distinct().ToArray();
        if (lista.Length == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await banco.Fornecedores.AsNoTracking()
            .Where(fornecedor => fornecedor.ContaId == contaId && lista.Contains(fornecedor.Id))
            .ToDictionaryAsync(fornecedor => fornecedor.Id, fornecedor => fornecedor.Nome, ct);
    }

    public Task SalvarNegocioAsync(CancellationToken ct) => banco.SaveChangesAsync(ct);

    public async Task<IReadOnlyList<TarefaNaAgenda>> ListarTarefasDaAgendaAsync(
        Guid contaId,
        DateOnly? de,
        DateOnly? ate,
        CancellationToken ct)
    {
        var doEvento = banco.Tarefas.AsNoTracking().Where(item => item.ContaId == contaId && item.Prazo != null);
        var doFunil = banco.TarefasFunil.AsNoTracking().Where(item => item.ContaId == contaId);
        if (de is DateOnly inicio)
        {
            doEvento = doEvento.Where(item => item.Prazo >= inicio);
            doFunil = doFunil.Where(item => item.Prazo >= inicio);
        }

        if (ate is DateOnly fim)
        {
            doEvento = doEvento.Where(item => item.Prazo <= fim);
            doFunil = doFunil.Where(item => item.Prazo <= fim);
        }

        var eventos = await (
            from tarefa in doEvento
            join evento in banco.Eventos.AsNoTracking() on tarefa.EventoId equals evento.Id
            select new TarefaNaAgenda(
                tarefa.Id,
                tarefa.Titulo,
                tarefa.Prazo!.Value,
                tarefa.Situacao == SituacaoTarefa.Concluida,
                tarefa.EventoId,
                null,
                evento.Nome)).ToListAsync(ct);
        var funil = await (
            from tarefa in doFunil
            join oportunidade in banco.Oportunidades.AsNoTracking() on tarefa.OportunidadeId equals oportunidade.Id into ops
            from oportunidade in ops.DefaultIfEmpty()
            select new TarefaNaAgenda(
                tarefa.Id,
                tarefa.Titulo,
                tarefa.Prazo,
                tarefa.Completa,
                null,
                tarefa.OportunidadeId,
                oportunidade == null ? null : oportunidade.Nome)).ToListAsync(ct);
        return [.. eventos, .. funil];
    }

    public async Task<IReadOnlyList<CompromissoAgenda>> ListarCompromissosAsync(
        Guid contaId,
        DateOnly? de,
        DateOnly? ate,
        CancellationToken ct)
    {
        var consulta = banco.Compromissos.AsNoTracking()
            .Where(item => item.ContaId == contaId && item.Data != null);
        if (de is DateOnly inicio)
        {
            consulta = consulta.Where(item => item.Data >= inicio);
        }

        if (ate is DateOnly fim)
        {
            consulta = consulta.Where(item => item.Data <= fim);
        }

        return await consulta.OrderBy(item => item.Data).ThenBy(item => item.Hora).ToListAsync(ct);
    }

    public Task<CompromissoAgenda?> ObterCompromissoAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.Compromissos.FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirCompromissoAsync(CompromissoAgenda compromisso, CancellationToken ct)
    {
        banco.Compromissos.Add(compromisso);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverCompromissoAsync(CompromissoAgenda compromisso, CancellationToken ct)
    {
        banco.Compromissos.Remove(compromisso);
        await banco.SaveChangesAsync(ct);
    }

    public Task<bool> TemCompromissoNaDataAsync(Guid contaId, DateOnly data, CancellationToken ct) =>
        banco.Compromissos.AsNoTracking().AnyAsync(item => item.ContaId == contaId && item.Data == data, ct);

    public async Task<IReadOnlyList<Oportunidade>> ListarOportunidadesAsync(
        Guid contaId,
        FiltroOportunidades filtro,
        CancellationToken ct)
    {
        var consulta = OportunidadesCompletas().AsNoTracking().Where(item => item.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(filtro.Nome))
        {
            var nome = filtro.Nome.Trim();
            consulta = consulta.Where(item => EF.Functions.ILike(item.Nome, $"%{nome}%"));
        }

        if (!string.IsNullOrWhiteSpace(filtro.Responsavel))
        {
            var responsavel = filtro.Responsavel.Trim();
            consulta = consulta.Where(item => item.Responsavel == responsavel);
        }

        if (!string.IsNullOrWhiteSpace(filtro.TipoEvento) &&
            Enum.TryParse<TipoEvento>(filtro.TipoEvento, true, out var tipo))
        {
            consulta = consulta.Where(item => item.TipoEvento == tipo);
        }

        if (filtro.DataDe is DateOnly de)
        {
            consulta = consulta.Where(item => item.DataPrevista >= de);
        }

        if (filtro.DataAte is DateOnly ate)
        {
            consulta = consulta.Where(item => item.DataPrevista <= ate);
        }

        consulta = (filtro.Ordenacao ?? "").ToLowerInvariant() switch
        {
            "nome" => consulta.OrderBy(item => item.Nome),
            "valor" => consulta.OrderByDescending(item => item.ValorProposta),
            "data" => consulta.OrderBy(item => item.DataPrevista),
            _ => consulta.OrderByDescending(item => item.CriadoEm),
        };

        return await consulta.ToListAsync(ct);
    }

    public Task<Oportunidade?> ObterOportunidadeAsync(Guid contaId, Guid id, CancellationToken ct) =>
        OportunidadesCompletas().FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task<List<EstagioFunil>> ListarEstagiosFunilAsync(Guid contaId, CancellationToken ct)
    {
        var estagios = await banco.EstagiosFunil.Where(item => item.ContaId == contaId).ToListAsync(ct);
        if (estagios.Count > 0)
        {
            return estagios;
        }

        var padrao = EstagiosFunil.Padrao(contaId);
        banco.EstagiosFunil.AddRange(padrao);
        try
        {
            await banco.SaveChangesAsync(ct);
            return padrao;
        }
        catch (DbUpdateException)
        {
            // Outra requisição criou os padrões ao mesmo tempo (índice único de Contratado/Descartado).
            foreach (var item in padrao)
            {
                banco.Entry(item).State = EntityState.Detached;
            }

            return await banco.EstagiosFunil.Where(item => item.ContaId == contaId).ToListAsync(ct);
        }
    }

    public async Task<IReadOnlyList<ContatoNaConta>> ListarContatosDaContaAsync(Guid contaId, CancellationToken ct)
    {
        var leads = await banco.Oportunidades.AsNoTracking()
            .Where(item => item.ContaId == contaId)
            .SelectMany(item => item.Contatos.Select(contato => new
            {
                item.Id,
                item.Nome,
                Estagio = item.EstagioFunil!.Nome,
                contato.Telefone,
                contato.Email,
            }))
            .ToListAsync(ct);
        var clientes = await banco.Clientes.AsNoTracking()
            .Where(item => item.ContaId == contaId)
            .Select(item => new { item.Id, item.Nome, item.Ddi, item.Celular, item.TelefoneFixo, item.Email })
            .ToListAsync(ct);
        return leads
            .Select(l => new ContatoNaConta("oportunidade", l.Id, l.Nome, l.Estagio, [l.Telefone], l.Email))
            .Concat(clientes.Select(c => new ContatoNaConta(
                "cliente", c.Id, c.Nome, null, [c.Ddi + c.Celular, c.Celular, c.TelefoneFixo], c.Email)))
            .ToArray();
    }

    public async Task<IReadOnlyDictionary<string, string>> NomesResponsaveisAsync(Guid contaId, CancellationToken ct)
    {
        var nomes = await banco.Membros.AsNoTracking()
            .Where(item => item.ContaId == contaId)
            .ToDictionaryAsync(item => item.Id.ToString(), item => item.Nome, ct);
        var dona = await banco.Perfis.AsNoTracking()
            .Where(item => item.ContaId == contaId)
            .Select(item => item.Responsavel ?? item.NomeEmpresa)
            .FirstOrDefaultAsync(ct);
        nomes[contaId.ToString()] = string.IsNullOrWhiteSpace(dona) ? "Dona da conta" : dona;
        return nomes;
    }

    public void AdicionarContatoOportunidade(ContatoOportunidade contato) => banco.Set<ContatoOportunidade>().Add(contato);

    public void AdicionarEstagioFunil(EstagioFunil estagio) => banco.EstagiosFunil.Add(estagio);

    public void RemoverEstagioFunil(EstagioFunil estagio) => banco.EstagiosFunil.Remove(estagio);

    public Task<List<Oportunidade>> ListarOportunidadesDoEstagioAsync(Guid contaId, Guid estagioId, CancellationToken ct) =>
        banco.Oportunidades.Where(item => item.ContaId == contaId && item.EstagioFunilId == estagioId).ToListAsync(ct);

    public async Task InserirOportunidadeAsync(Oportunidade oportunidade, CancellationToken ct)
    {
        banco.Oportunidades.Add(oportunidade);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverOportunidadeAsync(Oportunidade oportunidade, CancellationToken ct)
    {
        banco.Oportunidades.Remove(oportunidade);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ContagemOportunidadeEstagio>> ContarOportunidadesPorEstagioAsync(
        Guid contaId,
        CancellationToken ct)
    {
        var grupos = await banco.Oportunidades.AsNoTracking()
            .Where(item => item.ContaId == contaId)
            .GroupBy(item => item.EstagioFunilId)
            .Select(grupo => new
            {
                Estagio = grupo.Key,
                Quantidade = grupo.Count(),
                Valor = grupo.Sum(item => item.ValorProposta ?? 0),
            })
            .ToListAsync(ct);
        return grupos.Select(g => new ContagemOportunidadeEstagio(g.Estagio, g.Quantidade, g.Valor)).ToArray();
    }

    public async Task<IReadOnlyDictionary<Guid, Guid>> EventosDasOportunidadesAsync(Guid contaId, IEnumerable<Guid> ids, CancellationToken ct)
    {
        var lista = ids.Distinct().ToArray();
        if (lista.Length == 0)
        {
            return new Dictionary<Guid, Guid>();
        }

        return await banco.Oportunidades.AsNoTracking()
            .Where(item => item.ContaId == contaId && item.EventoId != null && lista.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, item => item.EventoId!.Value, ct);
    }

    public Task<Oportunidade?> OportunidadeDoEventoAsync(Guid contaId, Guid eventoId, CancellationToken ct) =>
        OportunidadesCompletas().FirstOrDefaultAsync(item => item.ContaId == contaId && item.EventoId == eventoId, ct);

    public async Task<bool> InserirCobrancaAsync(Cliente? clienteNovo, Oportunidade? oportunidadeNova, ContratoFunil contrato, CancellationToken ct)
    {
        if (clienteNovo is not null)
        {
            banco.Clientes.Add(clienteNovo);
        }

        if (oportunidadeNova is not null)
        {
            banco.Oportunidades.Add(oportunidadeNova);
        }

        banco.ContratosFunil.Add(contrato);
        try
        {
            await banco.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateException erro) when (oportunidadeNova?.EventoId is not null
            && erro.InnerException is Npgsql.PostgresException { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_Oportunidades_EventoId" })
        {
            // Outro pedido criou a oportunidade deste evento ao mesmo tempo (card #122). Nada foi gravado.
            banco.DescartarAlteracoes();
            return false;
        }
    }

    public async Task<IReadOnlyDictionary<Guid, string>> NomesOportunidadesAsync(
        Guid contaId,
        IEnumerable<Guid> ids,
        CancellationToken ct)
    {
        var lista = ids.Distinct().ToArray();
        if (lista.Length == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await banco.Oportunidades.AsNoTracking()
            .Where(item => item.ContaId == contaId && lista.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, item => item.Nome, ct);
    }

    public async Task<IReadOnlyList<Oportunidade>> ListarOportunidadesPorCriacaoAsync(
        Guid contaId,
        DateTimeOffset inicio,
        DateTimeOffset fim,
        CancellationToken ct) =>
        await OportunidadesCompletas().AsNoTracking()
            .Where(item => item.ContaId == contaId && item.CriadoEm >= inicio && item.CriadoEm <= fim)
            .ToListAsync(ct);

    public async Task<IReadOnlyList<Oportunidade>> ListarOportunidadesPorEntradaEstagioAsync(
        Guid contaId,
        DateTimeOffset inicio,
        DateTimeOffset fim,
        CancellationToken ct) =>
        await OportunidadesCompletas().AsNoTracking()
            .Where(item => item.ContaId == contaId && item.EntradaNoEstagioEm >= inicio && item.EntradaNoEstagioEm <= fim)
            .ToListAsync(ct);

    public async Task<IReadOnlyList<LeadRsvp>> ListarLeadsRsvpAtivosAsync(Guid contaId, string? busca, CancellationToken ct)
    {
        var consulta = banco.LeadsRsvp.AsNoTracking()
            .Where(item => item.ContaId == contaId && item.Situacao == SituacaoLeadRsvp.Ativo);
        if (!string.IsNullOrWhiteSpace(busca))
        {
            var texto = busca.Trim();
            consulta = consulta.Where(item =>
                EF.Functions.ILike(item.NomeConvite, $"%{texto}%") ||
                EF.Functions.ILike(item.NomeEvento, $"%{texto}%"));
        }

        return await consulta.OrderByDescending(item => item.CriadoEm).ToListAsync(ct);
    }

    public Task<LeadRsvp?> ObterLeadRsvpAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.LeadsRsvp.FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirLeadRsvpAsync(LeadRsvp lead, CancellationToken ct)
    {
        banco.LeadsRsvp.Add(lead);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<LeadRsvp>> ListarLeadsRsvpPeriodoAsync(
        Guid contaId,
        DateTimeOffset inicio,
        DateTimeOffset fim,
        CancellationToken ct) =>
        await banco.LeadsRsvp.AsNoTracking()
            .Where(item => item.ContaId == contaId && item.CriadoEm >= inicio && item.CriadoEm <= fim)
            .ToListAsync(ct);

    public Task<int> ContarLeadsRsvpConvertidosAntesAsync(Guid contaId, DateTimeOffset limite, CancellationToken ct) =>
        banco.LeadsRsvp.AsNoTracking().CountAsync(
            item => item.ContaId == contaId &&
                    item.Situacao == SituacaoLeadRsvp.Convertido &&
                    item.CriadoEm < limite,
            ct);

    public Task<MetricasRsvpFunil?> ObterMetricasRsvpFunilAsync(Guid contaId, CancellationToken ct) =>
        banco.MetricasRsvpFunil.AsNoTracking().FirstOrDefaultAsync(item => item.ContaId == contaId, ct);

    public async Task IncrementarVisualizacaoRsvpAsync(Guid contaId, CancellationToken ct)
    {
        var metricas = await GarantirMetricasRsvpAsync(contaId, ct);
        metricas.Visualizacoes++;
        await banco.SaveChangesAsync(ct);
    }

    public async Task IncrementarCliqueRsvpAsync(Guid contaId, CancellationToken ct)
    {
        var metricas = await GarantirMetricasRsvpAsync(contaId, ct);
        metricas.CliquesBotao++;
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ContratoFunil>> ListarContratosFunilAsync(
        Guid contaId,
        SituacaoContratoFunil? situacao,
        string? busca,
        DateOnly? criadoDe,
        DateOnly? criadoAte,
        CancellationToken ct)
    {
        var consulta = banco.ContratosFunil.AsNoTracking()
            .Include(item => item.Parcelas).ThenInclude(parcela => parcela.Recebimentos)
            .Where(item => item.ContaId == contaId);
        if (situacao is SituacaoContratoFunil filtro)
        {
            consulta = consulta.Where(item => item.Situacao == filtro);
        }

        if (criadoDe is DateOnly de)
        {
            var inicio = new DateTimeOffset(de.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
            consulta = consulta.Where(item => item.CriadoEm >= inicio);
        }

        if (criadoAte is DateOnly ate)
        {
            var fim = new DateTimeOffset(ate.ToDateTime(TimeOnly.MaxValue), TimeSpan.Zero);
            consulta = consulta.Where(item => item.CriadoEm <= fim);
        }

        var itens = await consulta.OrderByDescending(item => item.CriadoEm).ToListAsync(ct);
        if (string.IsNullOrWhiteSpace(busca))
        {
            return itens;
        }

        var texto = busca.Trim();
        var nomes = await NomesOportunidadesAsync(contaId, itens.Select(i => i.OportunidadeId), ct);
        return itens.Where(item =>
            nomes.TryGetValue(item.OportunidadeId, out var nome) &&
            nome.Contains(texto, StringComparison.OrdinalIgnoreCase)).ToArray();
    }

    public Task<ContratoFunil?> ObterContratoFunilAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.ContratosFunil
            .Include(item => item.Parcelas).ThenInclude(parcela => parcela.Recebimentos)
            .FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirContratoFunilAsync(ContratoFunil contrato, CancellationToken ct)
    {
        banco.ContratosFunil.Add(contrato);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverContratoFunilAsync(ContratoFunil contrato, CancellationToken ct)
    {
        banco.ContratosFunil.Remove(contrato);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<OrcamentoFunil>> ListarOrcamentosFunilAsync(
        Guid contaId,
        SituacaoOrcamentoFunil? situacao,
        string? busca,
        DateOnly? criadoDe,
        DateOnly? criadoAte,
        CancellationToken ct)
    {
        var consulta = banco.OrcamentosFunil.AsNoTracking()
            .Include(item => item.Parcelas)
            .Where(item => item.ContaId == contaId);
        if (situacao is SituacaoOrcamentoFunil filtro)
        {
            consulta = consulta.Where(item => item.Situacao == filtro);
        }

        if (criadoDe is DateOnly de)
        {
            var inicio = new DateTimeOffset(de.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
            consulta = consulta.Where(item => item.CriadoEm >= inicio);
        }

        if (criadoAte is DateOnly ate)
        {
            var fim = new DateTimeOffset(ate.ToDateTime(TimeOnly.MaxValue), TimeSpan.Zero);
            consulta = consulta.Where(item => item.CriadoEm <= fim);
        }

        var itens = await consulta.OrderByDescending(item => item.CriadoEm).ToListAsync(ct);
        if (string.IsNullOrWhiteSpace(busca))
        {
            return itens;
        }

        var texto = busca.Trim();
        var nomes = await NomesOportunidadesAsync(contaId, itens.Select(i => i.OportunidadeId), ct);
        return itens.Where(item =>
            nomes.TryGetValue(item.OportunidadeId, out var nome) &&
            nome.Contains(texto, StringComparison.OrdinalIgnoreCase)).ToArray();
    }

    public Task<OrcamentoFunil?> ObterOrcamentoFunilAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.OrcamentosFunil
            .Include(item => item.Parcelas)
            .FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirOrcamentoFunilAsync(OrcamentoFunil orcamento, CancellationToken ct)
    {
        banco.OrcamentosFunil.Add(orcamento);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<OrcamentoFunil?> OrcamentoAprovadoDaOportunidadeAsync(Guid contaId, Guid oportunidadeId, CancellationToken ct) =>
        await banco.OrcamentosFunil.AsNoTracking()
            .Include(item => item.Parcelas)
            .Where(item => item.ContaId == contaId
                && item.OportunidadeId == oportunidadeId
                && item.Situacao != SituacaoOrcamentoFunil.Cancelado
                && item.Resposta == RespostaProposta.Aceitar)
            .OrderByDescending(item => item.RespostaEm)
            .FirstOrDefaultAsync(ct);

    public async Task SubstituirParcelasContratoAsync(Guid contratoId, IReadOnlyList<ParcelaContrato> parcelas, CancellationToken ct)
    {
        await banco.Set<ParcelaContrato>().Where(parcela => parcela.ContratoFunilId == contratoId).ExecuteDeleteAsync(ct);
        banco.Set<ParcelaContrato>().AddRange(parcelas);
        await banco.SaveChangesAsync(ct);
    }

    public async Task SubstituirParcelasOrcamentoAsync(Guid orcamentoId, IReadOnlyList<ParcelaOrcamento> parcelas, CancellationToken ct)
    {
        await banco.Set<ParcelaOrcamento>().Where(parcela => parcela.OrcamentoFunilId == orcamentoId).ExecuteDeleteAsync(ct);
        banco.Set<ParcelaOrcamento>().AddRange(parcelas);
        await banco.SaveChangesAsync(ct);
    }

    public void AdicionarRecebimentoParcela(RecebimentoParcela recebimento) =>
        banco.Set<RecebimentoParcela>().Add(recebimento);

    public void RemoverRecebimentoParcela(RecebimentoParcela recebimento) =>
        banco.Set<RecebimentoParcela>().Remove(recebimento);

    public async Task RemoverOrcamentoFunilAsync(OrcamentoFunil orcamento, CancellationToken ct)
    {
        banco.OrcamentosFunil.Remove(orcamento);
        await banco.SaveChangesAsync(ct);
    }

    public Task<OrcamentoFunil?> OrcamentoFunilPorTokenAsync(string token, CancellationToken ct) =>
        banco.OrcamentosFunil
            .Include(item => item.Parcelas)
            .FirstOrDefaultAsync(item => item.TokenLink == token, ct);

    public void AdicionarRespostaProposta(RespostaPropostaFunil resposta) =>
        banco.RespostasPropostaFunil.Add(resposta);

    public async Task<IReadOnlyList<RespostaPropostaFunil>> RespostasPropostaAsync(Guid contaId, Guid orcamentoId, CancellationToken ct) =>
        await banco.RespostasPropostaFunil.AsNoTracking()
            .Where(item => item.ContaId == contaId && item.OrcamentoFunilId == orcamentoId)
            .OrderBy(item => item.Em)
            .ToListAsync(ct);

    public async Task<IReadOnlyDictionary<Guid, OrcamentoFunil>> PropostasDasOportunidadesAsync(
        Guid contaId,
        IEnumerable<Guid> oportunidadeIds,
        CancellationToken ct)
    {
        var ids = oportunidadeIds.Distinct().ToArray();
        if (ids.Length == 0)
        {
            return new Dictionary<Guid, OrcamentoFunil>();
        }

        var itens = await banco.OrcamentosFunil.AsNoTracking()
            .Where(item => item.ContaId == contaId &&
                ids.Contains(item.OportunidadeId) &&
                item.TokenLink != null &&
                item.Situacao != SituacaoOrcamentoFunil.Cancelado)
            .ToListAsync(ct);
        return itens
            .GroupBy(item => item.OportunidadeId)
            .ToDictionary(grupo => grupo.Key, grupo => grupo.OrderByDescending(item => item.EnviadoEm).First());
    }

    public async Task<IReadOnlyList<TarefaFunil>> ListarTarefasFunilAsync(
        Guid contaId,
        DateOnly? prazoDe,
        DateOnly? prazoAte,
        TipoTarefaFunil? tipo,
        string? responsavel,
        bool? completa,
        CancellationToken ct)
    {
        var consulta = banco.TarefasFunil.AsNoTracking().Include(item => item.Responsaveis).Where(item => item.ContaId == contaId);
        if (prazoDe is DateOnly de)
        {
            consulta = consulta.Where(item => item.Prazo >= de);
        }

        if (prazoAte is DateOnly ate)
        {
            consulta = consulta.Where(item => item.Prazo <= ate);
        }

        if (tipo is TipoTarefaFunil tipoFiltro)
        {
            consulta = consulta.Where(item => item.Tipo == tipoFiltro);
        }

        if (!string.IsNullOrWhiteSpace(responsavel))
        {
            // A tela manda "Organizer" ou "Assistente:<id>"; a tarefa guarda o id da dona ou da assistente.
            var texto = responsavel.Trim();
            if (texto == "Organizer")
            {
                texto = contaId.ToString();
            }
            else if (texto.StartsWith("Assistente:", StringComparison.Ordinal))
            {
                texto = texto["Assistente:".Length..];
            }

            consulta = consulta.Where(item => item.Responsavel == texto || item.Responsaveis.Any(r => r.ReferenciaId == texto));
        }

        if (completa is bool completaFiltro)
        {
            consulta = consulta.Where(item => item.Completa == completaFiltro);
        }

        return await consulta.OrderBy(item => item.Prazo).ToListAsync(ct);
    }

    public Task<TarefaFunil?> ObterTarefaFunilAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.TarefasFunil.Include(item => item.Responsaveis).FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirTarefaFunilAsync(TarefaFunil tarefa, CancellationToken ct)
    {
        banco.TarefasFunil.Add(tarefa);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverTarefaFunilAsync(TarefaFunil tarefa, CancellationToken ct)
    {
        banco.TarefasFunil.Remove(tarefa);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloServicoFunil>> ListarModelosServicoFunilAsync(
        Guid contaId,
        string? nome,
        CancellationToken ct)
    {
        var consulta = banco.ModelosServicoFunil.AsNoTracking().Where(item => item.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var texto = nome.Trim();
            consulta = consulta.Where(item => EF.Functions.ILike(item.Nome, $"%{texto}%"));
        }

        return await consulta.OrderBy(item => item.Nome).ToListAsync(ct);
    }

    public Task<ModeloServicoFunil?> ObterModeloServicoFunilAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.ModelosServicoFunil.FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirModeloServicoFunilAsync(ModeloServicoFunil modelo, CancellationToken ct)
    {
        banco.ModelosServicoFunil.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverModeloServicoFunilAsync(ModeloServicoFunil modelo, CancellationToken ct)
    {
        banco.ModelosServicoFunil.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ModeloOrcamentoFunil>> ListarModelosOrcamentoFunilAsync(
        Guid contaId,
        string? nome,
        CancellationToken ct)
    {
        var consulta = banco.ModelosOrcamentoFunil.AsNoTracking().Where(item => item.ContaId == contaId);
        if (!string.IsNullOrWhiteSpace(nome))
        {
            var texto = nome.Trim();
            consulta = consulta.Where(item => EF.Functions.ILike(item.Nome, $"%{texto}%"));
        }

        return await consulta.OrderBy(item => item.Nome).ToListAsync(ct);
    }

    public Task<ModeloOrcamentoFunil?> ObterModeloOrcamentoFunilAsync(Guid contaId, Guid id, CancellationToken ct) =>
        banco.ModelosOrcamentoFunil.FirstOrDefaultAsync(item => item.ContaId == contaId && item.Id == id, ct);

    public async Task InserirModeloOrcamentoFunilAsync(ModeloOrcamentoFunil modelo, CancellationToken ct)
    {
        banco.ModelosOrcamentoFunil.Add(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task RemoverModeloOrcamentoFunilAsync(ModeloOrcamentoFunil modelo, CancellationToken ct)
    {
        banco.ModelosOrcamentoFunil.Remove(modelo);
        await banco.SaveChangesAsync(ct);
    }

    public async Task<(Guid ContaId, string Nome)?> ResumoEventoPorIdAsync(Guid eventoId, CancellationToken ct)
    {
        var evento = await banco.Eventos.AsNoTracking()
            .Where(item => item.Id == eventoId)
            .Select(item => new { item.ContaId, item.Nome })
            .FirstOrDefaultAsync(ct);
        return evento is null ? null : (evento.ContaId, evento.Nome);
    }

    private async Task<MetricasRsvpFunil> GarantirMetricasRsvpAsync(Guid contaId, CancellationToken ct)
    {
        var metricas = await banco.MetricasRsvpFunil.FirstOrDefaultAsync(item => item.ContaId == contaId, ct);
        if (metricas is not null)
        {
            return metricas;
        }

        metricas = new MetricasRsvpFunil { Id = Guid.NewGuid(), ContaId = contaId };
        banco.MetricasRsvpFunil.Add(metricas);
        await banco.SaveChangesAsync(ct);
        return metricas;
    }

    private IQueryable<Oportunidade> OportunidadesCompletas() =>
        banco.Oportunidades.Include(item => item.Contatos).Include(item => item.EstagioFunil);

    private IQueryable<ModeloEvento> ModelosCompletos() =>
        banco.Modelos
            .Include(modelo => modelo.Servicos)
            .Include(modelo => modelo.Etapas)
            .Include(modelo => modelo.Tarefas).ThenInclude(tarefa => tarefa.Checklist)
            .Include(modelo => modelo.Vinculos)
            .AsSplitQuery();

    private IQueryable<ModeloBriefing> BriefingsCompletos() =>
        banco.ModelosBriefing
            .Include(modelo => modelo.Secoes).ThenInclude(secao => secao.Perguntas);

    private IQueryable<ModeloRoteiro> RoteirosCompletos() =>
        banco.ModelosRoteiro
            .Include(modelo => modelo.Secoes).ThenInclude(secao => secao.Itens);

    private IQueryable<ModeloCronograma> CronogramasCompletos() =>
        banco.ModelosCronograma.Include(modelo => modelo.Itens);

    private IQueryable<ModeloInspiracao> InspiracoesCompletas() =>
        banco.ModelosInspiracao.Include(modelo => modelo.Itens);

    private IQueryable<Fornecedor> FornecedoresCompletos() =>
        banco.Fornecedores
            .Include(fornecedor => fornecedor.Telefones)
            .Include(fornecedor => fornecedor.Emails)
            .Include(fornecedor => fornecedor.Orcamentos)
            .Include(fornecedor => fornecedor.Servicos);
}
