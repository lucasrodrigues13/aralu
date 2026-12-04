using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Project.Application.Arquivos;
using Project.Application.Comum;
using Project.Application.Negocio;
using Project.Domain.Comum;
using Project.Domain.Contratos;
using Project.Domain.Eventos;
using Project.Domain.Fornecedores;
using Project.Domain.Funil;
using Project.Domain.Modelos;

namespace Project.Infrastructure.Persistencia;

/// <summary>Um modelo global publicado, como a assinante vê na lista.</summary>
public sealed record ModeloGlobalResumo(string Tipo, Guid Id, string Nome, string? Descricao, DateTimeOffset PublicadoEm);

/// <summary>Um modelo da conta vitrine, como o Admin vê: publicado ou rascunho.</summary>
public sealed record ModeloGlobalAdmin(string Tipo, Guid Id, string Nome, bool Publicado, string? Descricao, DateTimeOffset? PublicadoEm);

/// <summary>Tela do Admin: o id da conta vitrine (para operar como ela) e os modelos dela.</summary>
public sealed record ModelosGlobaisAdmin(Guid ContaVitrineId, IReadOnlyList<ModeloGlobalAdmin> Modelos);

/// <summary>
/// Modelos globais (SPEC-084): modelos da conta vitrine que o Admin publicou, que toda assinante vê e clona.
/// <para>
/// Este é o único lugar que lê modelo de outra conta. Toda leitura ignora o filtro global por conta e, no lugar dele,
/// exige a conta vitrine, cujo id vem do banco e nunca do pedido. Para a assinante, exige também que o modelo esteja
/// no catálogo de publicados. Nada aqui altera modelo da vitrine: o clone só insere, na conta de quem chama.
/// </para>
/// </summary>
public sealed class ModelosGlobaisServico(AppDbContext banco, IArmazenamentoArquivo arquivos, ILogger<ModelosGlobaisServico> logs)
{
    public const string ErroArquivo = "Não foi possível copiar um arquivo deste modelo. Tente de novo em instantes.";

    /// <summary>Com propriedades (e não construtor) para o EF conseguir filtrar pelo id depois da projeção.</summary>
    private sealed class Par
    {
        public Guid Id { get; init; }

        public string Nome { get; init; } = "";
    }

    public Task<Guid?> ContaVitrineAsync(CancellationToken ct) =>
        banco.Contas.AsNoTracking().Where(conta => conta.Vitrine).Select(conta => (Guid?)conta.Id).FirstOrDefaultAsync(ct);

    /// <summary>Publicados dos tipos pedidos, por tipo e nome. Linha do catálogo sem modelo (excluído) não aparece.</summary>
    public async Task<IReadOnlyList<ModeloGlobalResumo>> ListarAsync(IReadOnlyCollection<TipoModeloGlobal> tipos, CancellationToken ct)
    {
        if (tipos.Count == 0 || await ContaVitrineAsync(ct) is not Guid vitrine)
        {
            return [];
        }

        var publicados = await banco.ModelosGlobais.AsNoTracking().Where(item => tipos.Contains(item.Tipo)).ToListAsync(ct);
        var lista = new List<ModeloGlobalResumo>();
        foreach (var grupo in publicados.GroupBy(item => item.Tipo))
        {
            var ids = grupo.Select(item => item.ModeloId).ToArray();
            var nomes = await Nomes(grupo.Key, vitrine).Where(par => ids.Contains(par.Id)).ToDictionaryAsync(par => par.Id, par => par.Nome, ct);
            lista.AddRange(grupo
                .Where(item => nomes.ContainsKey(item.ModeloId))
                .Select(item => new ModeloGlobalResumo(TiposModeloGlobal.Rota(item.Tipo), item.ModeloId, nomes[item.ModeloId], item.Descricao, item.PublicadoEm)));
        }

        return lista
            .OrderBy(item => item.Tipo, StringComparer.Ordinal)
            .ThenBy(item => item.Nome, StringComparer.CurrentCultureIgnoreCase)
            .ToArray();
    }

    /// <summary>
    /// O modelo publicado, no formato de leitura do tipo. Nulo se não existe, não é da vitrine ou não está publicado.
    /// O serviço do cadastro da vitrine não vai na leitura; arquivo só abre por <see cref="AbrirArquivoAsync"/>.
    /// </summary>
    public async Task<object?> LerAsync(TipoModeloGlobal tipo, Guid id, CancellationToken ct)
    {
        if (await VitrineDoPublicadoAsync(tipo, id, ct) is not Guid vitrine)
        {
            return null;
        }

        switch (tipo)
        {
            case TipoModeloGlobal.Evento:
                if (await Eventos(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } evento)
                {
                    return null;
                }

                var cadastro = await CadastroAsync(vitrine, ct);
                var leitura = ModeloServico.Ler(evento, cadastro.ToDictionary(item => item.Id, item => item.Nome));
                return leitura with { Servicos = leitura.Servicos.Select(servico => servico with { ServicoContaId = null, NoCadastro = false }).ToArray() };
            case TipoModeloGlobal.Contrato:
                return await Contratos(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } contrato ? ContratoServico.Ler(contrato) : null;
            case TipoModeloGlobal.Briefing:
                return await Briefings(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } briefing ? BriefingServico.Ler(briefing) : null;
            case TipoModeloGlobal.Roteiro:
                return await Roteiros(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } roteiro ? RoteiroServico.Ler(roteiro) : null;
            case TipoModeloGlobal.Cronograma:
                return await Cronogramas(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } cronograma ? CronogramaServico.Ler(cronograma) : null;
            case TipoModeloGlobal.Inspiracao:
                return await Inspiracoes(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } inspiracao ? InspiracaoServico.Ler(inspiracao) : null;
            case TipoModeloGlobal.Mensagem:
                return await Mensagens(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } mensagem ? MensagemServico.Ler(mensagem) : null;
            case TipoModeloGlobal.ServicoFunil:
                return await ServicosFunil(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } servico ? ModeloServicoFunilServico.Ler(servico) : null;
            case TipoModeloGlobal.OrcamentoFunil:
                return await OrcamentosFunil(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } orcamento ? ModeloOrcamentoFunilServico.Ler(orcamento) : null;
            default:
                return null;
        }
    }

    /// <summary>Arquivo de um modelo publicado (foto de inspiração, logo, fundo, Word, foto da página de aceite).</summary>
    public async Task<ArquivoAberto?> AbrirArquivoAsync(TipoModeloGlobal tipo, Guid id, Guid arquivoId, CancellationToken ct)
    {
        if (await VitrineDoPublicadoAsync(tipo, id, ct) is not Guid vitrine)
        {
            return null;
        }

        IEnumerable<Guid?> doModelo = tipo switch
        {
            TipoModeloGlobal.Inspiracao => (await Inspiracoes(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct))?.Itens.Select(item => item.ArquivoId) ?? [],
            TipoModeloGlobal.Contrato => await Contratos(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } contrato
                ? [contrato.LogoArquivoId, contrato.FundoArquivoId, contrato.WordArquivoId]
                : [],
            TipoModeloGlobal.OrcamentoFunil => await OrcamentosFunil(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is { } orcamento
                ? ExtrasAceite.Ler(orcamento.ExtrasAceite).Midias.Select(midia => (Guid?)midia.ArquivoId)
                : [],
            _ => [],
        };
        return doModelo.Contains(arquivoId) ? await arquivos.AbrirDeOutraContaAsync(arquivoId, vitrine, ct) : null;
    }

    /// <summary>
    /// Clona o modelo publicado para a conta dada: cópia completa, com ids novos, sem nenhuma referência à vitrine.
    /// Grava tudo de uma vez; se algo falhar, nada fica na conta e os arquivos já copiados são apagados.
    /// Devolve a leitura do modelo novo, no formato do tipo.
    /// </summary>
    public async Task<Resultado<object>> ClonarAsync(Guid contaId, TipoModeloGlobal tipo, Guid id, CancellationToken ct)
    {
        if (await VitrineDoPublicadoAsync(tipo, id, ct) is not Guid vitrine || vitrine == contaId)
        {
            return Resultado<object>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var copia = new Copia(this, banco, arquivos, vitrine, contaId);
        try
        {
            var leitura = await copia.CopiarAsync(tipo, id, ct);
            if (leitura is null)
            {
                copia.Desfazer();
                return Resultado<object>.Erro(Codigos.Indisponivel, "Indisponível.");
            }

            await banco.SaveChangesAsync(ct);
            return Resultado<object>.Sucesso(leitura());
        }
        catch (ArquivoNaoCopiado)
        {
            copia.Desfazer();
            return Resultado<object>.Erro(Codigos.Validacao, ErroArquivo);
        }
        catch (Exception erro) when (erro is DbUpdateException or IOException)
        {
            logs.LogError(erro, "Clone do modelo global {Tipo} {Modelo} falhou na conta {Conta}.", tipo, id, contaId);
            copia.Desfazer();
            return Resultado<object>.Erro(Codigos.Validacao, "Não foi possível copiar o modelo. Tente de novo em instantes.");
        }
    }

    /// <summary>Admin: todos os modelos da conta vitrine, com a situação de cada um.</summary>
    public async Task<ModelosGlobaisAdmin?> ListarParaAdminAsync(CancellationToken ct)
    {
        if (await ContaVitrineAsync(ct) is not Guid vitrine)
        {
            return null;
        }

        var publicados = (await banco.ModelosGlobais.AsNoTracking().ToListAsync(ct)).ToDictionary(item => (item.Tipo, item.ModeloId));
        var lista = new List<ModeloGlobalAdmin>();
        foreach (var tipo in Enum.GetValues<TipoModeloGlobal>())
        {
            var modelos = await Nomes(tipo, vitrine).ToListAsync(ct);
            lista.AddRange(modelos
                .OrderBy(par => par.Nome, StringComparer.CurrentCultureIgnoreCase)
                .Select(par =>
                {
                    var publicado = publicados.GetValueOrDefault((tipo, par.Id));
                    return new ModeloGlobalAdmin(TiposModeloGlobal.Rota(tipo), par.Id, par.Nome, publicado is not null, publicado?.Descricao, publicado?.PublicadoEm);
                }));
        }

        return new ModelosGlobaisAdmin(vitrine, lista);
    }

    /// <summary>Admin: publica o modelo da vitrine ou, se já está publicado, atualiza a descrição.</summary>
    public async Task<Resultado<ModeloGlobalAdmin>> PublicarAsync(TipoModeloGlobal tipo, Guid id, string? descricao, string usuarioId, CancellationToken ct)
    {
        var texto = Texto.Limpo(descricao);
        if (texto is { Length: > ModeloGlobal.DescricaoMaxima })
        {
            return Resultado<ModeloGlobalAdmin>.Erro(Codigos.Validacao, $"Use até {ModeloGlobal.DescricaoMaxima} caracteres na descrição.");
        }

        if (await ContaVitrineAsync(ct) is not Guid vitrine
            || await Nomes(tipo, vitrine).FirstOrDefaultAsync(par => par.Id == id, ct) is not { } modelo)
        {
            return Resultado<ModeloGlobalAdmin>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var publicado = await banco.ModelosGlobais.FirstOrDefaultAsync(item => item.Tipo == tipo && item.ModeloId == id, ct);
        if (publicado is null)
        {
            publicado = new ModeloGlobal { Id = Guid.NewGuid(), Tipo = tipo, ModeloId = id, PublicadoEm = Relogio.Agora, PublicadoPorUsuarioId = usuarioId };
            banco.ModelosGlobais.Add(publicado);
        }

        publicado.Descricao = texto;
        await banco.SaveChangesAsync(ct);
        return Resultado<ModeloGlobalAdmin>.Sucesso(new ModeloGlobalAdmin(TiposModeloGlobal.Rota(tipo), id, modelo.Nome, true, publicado.Descricao, publicado.PublicadoEm));
    }

    /// <summary>Admin: tira o modelo do catálogo. O modelo continua na vitrine, como rascunho; os clones não mudam.</summary>
    public async Task<bool> DespublicarAsync(TipoModeloGlobal tipo, Guid id, CancellationToken ct) =>
        await banco.ModelosGlobais.Where(item => item.Tipo == tipo && item.ModeloId == id).ExecuteDeleteAsync(ct) > 0;

    /// <summary>A conta vitrine, se o modelo está no catálogo de publicados; senão nulo.</summary>
    private async Task<Guid?> VitrineDoPublicadoAsync(TipoModeloGlobal tipo, Guid id, CancellationToken ct) =>
        await banco.ModelosGlobais.AsNoTracking().AnyAsync(item => item.Tipo == tipo && item.ModeloId == id, ct)
            ? await ContaVitrineAsync(ct)
            : null;

    private Task<List<ServicoConta>> CadastroAsync(Guid conta, CancellationToken ct) =>
        banco.ServicosConta.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta).ToListAsync(ct);

    // As consultas abaixo são as únicas que leem modelo sem o filtro global. Todas exigem a conta passada.

    private IQueryable<ModeloEvento> Eventos(Guid conta) =>
        banco.Modelos.AsNoTracking().IgnoreQueryFilters()
            .Include(item => item.Servicos)
            .Include(item => item.Etapas)
            .Include(item => item.Tarefas).ThenInclude(tarefa => tarefa.Checklist)
            .Include(item => item.Vinculos)
            .AsSplitQuery()
            .Where(item => item.ContaId == conta);

    private IQueryable<ContratoConta> Contratos(Guid conta) =>
        banco.Set<ContratoConta>().AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta);

    private IQueryable<ModeloBriefing> Briefings(Guid conta) =>
        banco.ModelosBriefing.AsNoTracking().IgnoreQueryFilters()
            .Include(item => item.Secoes).ThenInclude(secao => secao.Perguntas)
            .Where(item => item.ContaId == conta);

    private IQueryable<ModeloRoteiro> Roteiros(Guid conta) =>
        banco.ModelosRoteiro.AsNoTracking().IgnoreQueryFilters()
            .Include(item => item.Secoes).ThenInclude(secao => secao.Itens)
            .Where(item => item.ContaId == conta);

    private IQueryable<ModeloCronograma> Cronogramas(Guid conta) =>
        banco.ModelosCronograma.AsNoTracking().IgnoreQueryFilters().Include(item => item.Itens).Where(item => item.ContaId == conta);

    private IQueryable<ModeloInspiracao> Inspiracoes(Guid conta) =>
        banco.ModelosInspiracao.AsNoTracking().IgnoreQueryFilters().Include(item => item.Itens).Where(item => item.ContaId == conta);

    private IQueryable<ModeloMensagem> Mensagens(Guid conta) =>
        banco.ModelosMensagem.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta);

    private IQueryable<ModeloServicoFunil> ServicosFunil(Guid conta) =>
        banco.ModelosServicoFunil.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta);

    private IQueryable<ModeloOrcamentoFunil> OrcamentosFunil(Guid conta) =>
        banco.ModelosOrcamentoFunil.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta);

    /// <summary>Id e nome dos modelos de um tipo numa conta (a vitrine, ou a de destino para achar um nome livre).</summary>
    private IQueryable<Par> Nomes(TipoModeloGlobal tipo, Guid conta) => tipo switch
    {
        TipoModeloGlobal.Evento => banco.Modelos.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.Contrato => Contratos(conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.Briefing => banco.ModelosBriefing.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.Roteiro => banco.ModelosRoteiro.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.Cronograma => banco.ModelosCronograma.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta).Select(item => new Par { Id = item.Id, Nome = item.Titulo }),
        TipoModeloGlobal.Inspiracao => banco.ModelosInspiracao.AsNoTracking().IgnoreQueryFilters().Where(item => item.ContaId == conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.Mensagem => Mensagens(conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.ServicoFunil => ServicosFunil(conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        TipoModeloGlobal.OrcamentoFunil => OrcamentosFunil(conta).Select(item => new Par { Id = item.Id, Nome = item.Nome }),
        _ => throw new ArgumentOutOfRangeException(nameof(tipo)),
    };

    private sealed class ArquivoNaoCopiado : Exception;

    /// <summary>
    /// Uma operação de clone: põe no contexto a cópia do modelo e de tudo de que ele depende, sem gravar.
    /// Guarda o que já copiou, para o modelo vinculado duas vezes virar uma cópia só e para desfazer os arquivos.
    /// </summary>
    private sealed class Copia(ModelosGlobaisServico servico, AppDbContext banco, IArmazenamentoArquivo arquivos, Guid vitrine, Guid conta)
    {
        private readonly AppDbContext _banco = banco;
        private readonly Dictionary<Guid, Guid> _arquivos = [];
        private readonly Dictionary<(TipoModeloGlobal, Guid), Guid> _modelos = [];
        private readonly Dictionary<TipoModeloGlobal, HashSet<string>> _nomes = [];
        private Dictionary<string, ServicoConta>? _cadastro;

        public void Desfazer()
        {
            foreach (var arquivo in _arquivos.Values)
            {
                arquivos.DesfazerCopia(arquivo);
            }

            _banco.DescartarAlteracoes();
        }

        /// <summary>Põe a cópia no contexto e devolve como ler o modelo novo. Nulo se o original não existe na vitrine.</summary>
        public async Task<Func<object>?> CopiarAsync(TipoModeloGlobal tipo, Guid id, CancellationToken ct)
        {
            switch (tipo)
            {
                case TipoModeloGlobal.Briefing:
                    if (await servico.Briefings(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } briefing)
                    {
                        return null;
                    }

                    var novoBriefing = BriefingServico.Copiar(briefing, conta, await NomeLivreAsync(tipo, briefing.Nome, ct));
                    return Guardar(tipo, id, novoBriefing, novoBriefing.Id, () => BriefingServico.Ler(novoBriefing));

                case TipoModeloGlobal.Roteiro:
                    if (await servico.Roteiros(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } roteiro)
                    {
                        return null;
                    }

                    var novoRoteiro = RoteiroServico.Copiar(roteiro, conta, await NomeLivreAsync(tipo, roteiro.Nome, ct));
                    return Guardar(tipo, id, novoRoteiro, novoRoteiro.Id, () => RoteiroServico.Ler(novoRoteiro));

                case TipoModeloGlobal.Cronograma:
                    if (await servico.Cronogramas(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } cronograma)
                    {
                        return null;
                    }

                    var novoCronograma = CronogramaServico.Copiar(cronograma, conta, await NomeLivreAsync(tipo, cronograma.Titulo, ct));
                    return Guardar(tipo, id, novoCronograma, novoCronograma.Id, () => CronogramaServico.Ler(novoCronograma));

                case TipoModeloGlobal.Mensagem:
                    if (await servico.Mensagens(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } mensagem)
                    {
                        return null;
                    }

                    var novaMensagem = MensagemServico.Copiar(mensagem, conta, await NomeLivreAsync(tipo, mensagem.Nome, ct));
                    return Guardar(tipo, id, novaMensagem, novaMensagem.Id, () => MensagemServico.Ler(novaMensagem));

                case TipoModeloGlobal.Inspiracao:
                    if (await servico.Inspiracoes(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } inspiracao)
                    {
                        return null;
                    }

                    await CopiarArquivosAsync(inspiracao.Itens.Select(item => item.ArquivoId), ct);
                    var novaInspiracao = InspiracaoServico.Copiar(inspiracao, conta, await NomeLivreAsync(tipo, inspiracao.Nome, ct), ArquivoCopiado);
                    return Guardar(tipo, id, novaInspiracao, novaInspiracao.Id, () => InspiracaoServico.Ler(novaInspiracao));

                case TipoModeloGlobal.ServicoFunil:
                    if (await servico.ServicosFunil(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } servicoFunil)
                    {
                        return null;
                    }

                    var novoServico = ModeloServicoFunilServico.Copiar(servicoFunil, conta, await NomeLivreAsync(tipo, servicoFunil.Nome, ct));
                    return Guardar(tipo, id, novoServico, novoServico.Id, () => ModeloServicoFunilServico.Ler(novoServico));

                case TipoModeloGlobal.OrcamentoFunil:
                    if (await servico.OrcamentosFunil(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } orcamento)
                    {
                        return null;
                    }

                    await CopiarArquivosAsync(ExtrasAceite.Ler(orcamento.ExtrasAceite).Midias.Select(midia => (Guid?)midia.ArquivoId), ct);
                    var novoOrcamento = ModeloOrcamentoFunilServico.Copiar(orcamento, conta, await NomeLivreAsync(tipo, orcamento.Nome, ct), ArquivoCopiado);
                    return Guardar(tipo, id, novoOrcamento, novoOrcamento.Id, () => ModeloOrcamentoFunilServico.Ler(novoOrcamento));

                case TipoModeloGlobal.Contrato:
                    if (await servico.Contratos(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } contrato)
                    {
                        return null;
                    }

                    await CopiarArquivosAsync([contrato.LogoArquivoId, contrato.FundoArquivoId, contrato.WordArquivoId], ct);
                    var novoContrato = ContratoServico.Copiar(
                        contrato,
                        conta,
                        await NomeLivreAsync(tipo, contrato.Nome, ct),
                        ArquivoCopiadoOuNulo(contrato.LogoArquivoId),
                        ArquivoCopiadoOuNulo(contrato.FundoArquivoId),
                        ArquivoCopiadoOuNulo(contrato.WordArquivoId));
                    return Guardar(tipo, id, novoContrato, novoContrato.Id, () => ContratoServico.Ler(novoContrato));

                case TipoModeloGlobal.Evento:
                    return await CopiarEventoAsync(id, ct);

                default:
                    return null;
            }
        }

        private async Task<Func<object>?> CopiarEventoAsync(Guid id, CancellationToken ct)
        {
            if (await servico.Eventos(vitrine).FirstOrDefaultAsync(item => item.Id == id, ct) is not { } evento)
            {
                return null;
            }

            // Serviço: o nome que vale é o do cadastro da vitrine; na conta de destino, casa pelo nome ou é cadastrado.
            var daVitrine = (await servico.CadastroAsync(vitrine, ct)).ToDictionary(item => item.Id, item => item.Nome);
            _cadastro ??= (await servico.CadastroAsync(conta, ct))
                .GroupBy(item => Texto.ChaveComparacao(item.Nome))
                .ToDictionary(grupo => grupo.Key, grupo => grupo.First());
            var servicos = new Dictionary<Guid, ServicoConta>();
            foreach (var item in evento.Servicos)
            {
                var nome = item.ServicoContaId is Guid chave && daVitrine.TryGetValue(chave, out var doCadastro) ? doCadastro : item.Nome;
                nome = nome.Length > 200 ? nome[..200] : nome;
                var chaveNome = Texto.ChaveComparacao(nome);
                if (!_cadastro.TryGetValue(chaveNome, out var naConta))
                {
                    naConta = new ServicoConta { Id = Guid.NewGuid(), ContaId = conta, Nome = nome, Padrao = false };
                    _banco.ServicosConta.Add(naConta);
                    _cadastro[chaveNome] = naConta;
                }

                servicos[item.Id] = naConta;
            }

            // Modelo vinculado: clona junto, se estiver publicado. Vínculo com rascunho não vem.
            var vinculos = new Dictionary<Guid, Guid>();
            foreach (var vinculo in evento.Vinculos)
            {
                var tipoVinculo = vinculo.Tipo switch
                {
                    TipoVinculoModelo.Briefing => TipoModeloGlobal.Briefing,
                    TipoVinculoModelo.Roteiro => TipoModeloGlobal.Roteiro,
                    TipoVinculoModelo.Inspiracao => TipoModeloGlobal.Inspiracao,
                    _ => TipoModeloGlobal.Mensagem,
                };
                if (_modelos.TryGetValue((tipoVinculo, vinculo.BibliotecaId), out var jaCopiado))
                {
                    vinculos[vinculo.Id] = jaCopiado;
                    continue;
                }

                var publicado = await _banco.ModelosGlobais.AsNoTracking().AnyAsync(item => item.Tipo == tipoVinculo && item.ModeloId == vinculo.BibliotecaId, ct);
                if (publicado && await CopiarAsync(tipoVinculo, vinculo.BibliotecaId, ct) is not null)
                {
                    vinculos[vinculo.Id] = _modelos[(tipoVinculo, vinculo.BibliotecaId)];
                }
            }

            var novo = ModeloServico.Copiar(
                evento,
                conta,
                await NomeLivreAsync(TipoModeloGlobal.Evento, evento.Nome, ct),
                item => servicos[item.Id].Id,
                vinculo => vinculos.TryGetValue(vinculo.Id, out var copia) ? copia : null);
            foreach (var item in novo.Servicos)
            {
                // O nome guardado no serviço do modelo acompanha o do cadastro da conta.
                item.Nome = _cadastro.Values.First(servicoConta => servicoConta.Id == item.ServicoContaId).Nome;
            }

            return Guardar(TipoModeloGlobal.Evento, id, novo, novo.Id, () =>
                ModeloServico.Ler(novo, _cadastro.Values.ToDictionary(item => item.Id, item => item.Nome)));
        }

        private Func<object> Guardar(TipoModeloGlobal tipo, Guid origem, object entidade, Guid novoId, Func<object> leitura)
        {
            _banco.Add(entidade);
            _modelos[(tipo, origem)] = novoId;
            return leitura;
        }

        /// <summary>O nome do original; se a conta já tem modelo com esse nome, " (2)", " (3)"... (regra 7).</summary>
        private async Task<string> NomeLivreAsync(TipoModeloGlobal tipo, string nome, CancellationToken ct)
        {
            if (!_nomes.TryGetValue(tipo, out var usados))
            {
                usados = (await servico.Nomes(tipo, conta).Select(par => par.Nome).ToListAsync(ct)).Select(Texto.ChaveComparacao).ToHashSet();
                _nomes[tipo] = usados;
            }

            var livre = nome;
            for (var numero = 2; !usados.Add(Texto.ChaveComparacao(livre)); numero++)
            {
                livre = $"{nome} ({numero})";
            }

            return livre;
        }

        private async Task CopiarArquivosAsync(IEnumerable<Guid?> ids, CancellationToken ct)
        {
            foreach (var id in ids.OfType<Guid>().Distinct().Where(id => !_arquivos.ContainsKey(id)).ToArray())
            {
                var copiado = await arquivos.CopiarParaContaAsync(id, vitrine, conta, ct) ?? throw new ArquivoNaoCopiado();
                _arquivos[id] = copiado.Id;
            }
        }

        private Guid? ArquivoCopiado(Guid id) => _arquivos.TryGetValue(id, out var novo) ? novo : null;

        private Guid? ArquivoCopiadoOuNulo(Guid? id) => id is Guid valor ? ArquivoCopiado(valor) : null;
    }
}
