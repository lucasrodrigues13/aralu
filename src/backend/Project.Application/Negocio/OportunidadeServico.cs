using Project.Application.Comum;
using Project.Domain.Eventos;
using Project.Domain.Funil;

namespace Project.Application.Negocio;

public sealed record ContatoOportunidadeLeitura(Guid Id, string Nome, string? Telefone, string? Email, bool Contratante = false);

public sealed record OportunidadeLeitura(
    Guid Id,
    string Nome,
    string Estagio,
    string? Fonte,
    decimal? ValorProposta,
    string Responsavel,
    string? ServicoProduto,
    Guid? ModeloServicoFunilId,
    string? TipoEvento,
    int? QuantidadeConvidados,
    DateOnly? DataPrevista,
    string? Horarios,
    int? QuantidadePadrinhos,
    int? QuantidadeDamas,
    string? LocalCerimonia,
    string? EnderecoCerimonia,
    string? CepCerimonia,
    string? PaisCerimonia,
    string? NumeroCerimonia,
    string? BairroCerimonia,
    string? LocalRecepcao,
    string? EnderecoRecepcao,
    string? CepRecepcao,
    string? PaisRecepcao,
    string? NumeroRecepcao,
    string? BairroRecepcao,
    string? EstadoRecepcao,
    string? CidadeRecepcao,
    string? Uf,
    string? Cidade,
    string? MotivoDescarte,
    DateTimeOffset CriadoEm,
    DateTimeOffset EntradaNoEstagioEm,
    IReadOnlyList<ContatoOportunidadeLeitura> Contatos,
    Guid? ClienteId,
    Guid EstagioId,
    string TipoEstagio,
    string? FonteOutro,
    DateOnly? RetornarEm,
    TimeOnly? RetornarHora,
    bool ContatoRepetido,
    PropostaResumo? Proposta = null,
    TimeOnly? HoraConvite = null,
    TimeOnly? HoraCerimonia = null,
    TimeOnly? HoraRecepcao = null,
    TimeOnly? HoraFesta = null,
    string? CriadoPor = null,
    ContratanteDados? Contratante = null,
    bool DadosContratoCompletos = false,
    Guid? EventoId = null,
    string? TipoEventoOutro = null);

public sealed record ContatoOportunidadePedido(string? Nome, string? Telefone, string? Email, bool Contratante = false);

public sealed record SalvarOportunidade(
    string? Nome,
    string? Estagio,
    string? Fonte,
    decimal? ValorProposta,
    string? Responsavel,
    string? ServicoProduto,
    Guid? ModeloServicoFunilId,
    string? TipoEvento,
    int? QuantidadeConvidados,
    DateOnly? DataPrevista,
    string? Horarios,
    int? QuantidadePadrinhos,
    int? QuantidadeDamas,
    string? LocalCerimonia,
    string? EnderecoCerimonia,
    string? CepCerimonia,
    string? PaisCerimonia,
    string? NumeroCerimonia,
    string? BairroCerimonia,
    string? LocalRecepcao,
    string? EnderecoRecepcao,
    string? CepRecepcao,
    string? PaisRecepcao,
    string? NumeroRecepcao,
    string? BairroRecepcao,
    string? EstadoRecepcao,
    string? CidadeRecepcao,
    string? Uf,
    string? Cidade,
    string? MotivoDescarte,
    IReadOnlyList<ContatoOportunidadePedido>? Contatos,
    string? FonteOutro = null,
    DateOnly? RetornarEm = null,
    TimeOnly? RetornarHora = null,
    TimeOnly? HoraConvite = null,
    TimeOnly? HoraCerimonia = null,
    TimeOnly? HoraRecepcao = null,
    TimeOnly? HoraFesta = null,
    ContratanteDados? Contratante = null,
    /// <summary>Nome livre do tipo "Outro" (SPEC-072); obrigatório com tipo Outro, ignorado nos outros.</summary>
    string? TipoEventoOutro = null);

public sealed record MoverOportunidade(string? Estagio, string? MotivoDescarte);

public sealed record VincularClienteOportunidade(Guid? ClienteId);

/// <summary>Data de retorno do lead; data nula limpa o retorno (SPEC-031 §6.3).</summary>
public sealed record RetornoOportunidade(DateOnly? Data, TimeOnly? Hora);

/// <summary>Outro lead ou cliente da conta com o mesmo telefone ou e-mail.</summary>
public sealed record ContatoRepetidoLeitura(string Tipo, Guid Id, string Nome, string? Estagio);

public sealed record FiltroOportunidades(
    string? Nome,
    string? Responsavel,
    string? TipoEvento,
    DateOnly? DataDe,
    DateOnly? DataAte,
    string? Ordenacao);

public sealed record LeadPublicoPedido(
    string? Nome,
    string? ContatoNome,
    string? Telefone,
    string? Email,
    string? Fonte,
    string? TipoEvento = null,
    DateOnly? DataPrevista = null,
    int? QuantidadeConvidados = null,
    string? Cidade = null,
    string? Uf = null,
    string? Site = null,
    long? IniciadoEm = null,
    string? TipoEventoOutro = null)
{
    /// <summary>Envio antes disso (desde que o formulário abriu) é tratado como robô.</summary>
    public const long TempoMinimoMs = 3_000;
    public const int MaxNome = 120;
    public const int MaxContato = 200;
}

public sealed record ChecagemDataLeitura(bool TemCompromisso);

public sealed class OportunidadeServico(IDados dados)
{
    public async Task<IReadOnlyList<OportunidadeLeitura>> ListarAsync(
        Guid contaId,
        FiltroOportunidades filtro,
        CancellationToken ct)
    {
        var itens = await dados.ListarOportunidadesAsync(contaId, filtro, ct);
        var propostas = await dados.PropostasDasOportunidadesAsync(contaId, itens.Select(i => i.Id), ct);
        return itens.Select(item => Ler(item, OrcamentoFunilServico.Resumo(propostas.GetValueOrDefault(item.Id)))).ToArray();
    }

    public async Task<Resultado<OportunidadeLeitura>> ObterAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var item = await dados.ObterOportunidadeAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var propostas = await dados.PropostasDasOportunidadesAsync(contaId, [item.Id], ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(item, OrcamentoFunilServico.Resumo(propostas.GetValueOrDefault(item.Id))));
    }

    public async Task<Resultado<OportunidadeLeitura>> CriarAsync(Guid contaId, SalvarOportunidade pedido, CancellationToken ct, string? criadoPor = null)
    {
        var montado = await MontarAsync(contaId, Guid.NewGuid(), pedido, null, ct);
        if (!montado.Ok)
        {
            return Resultado<OportunidadeLeitura>.Erro(montado.Falha!.Codigo, montado.Falha.Mensagem);
        }

        var agora = Relogio.Agora;
        montado.Valor!.CriadoEm = agora;
        montado.Valor.EntradaNoEstagioEm = agora;
        montado.Valor.CriadoPor = criadoPor;
        await dados.InserirOportunidadeAsync(montado.Valor, ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(montado.Valor));
    }

    public async Task<Resultado<OportunidadeLeitura>> AtualizarAsync(
        Guid contaId,
        Guid id,
        SalvarOportunidade pedido,
        CancellationToken ct)
    {
        var item = await dados.ObterOportunidadeAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var montado = await MontarAsync(contaId, item.Id, pedido, item, ct);
        if (!montado.Ok)
        {
            return Resultado<OportunidadeLeitura>.Erro(montado.Falha!.Codigo, montado.Falha.Mensagem);
        }

        var novo = montado.Valor!;
        if (novo.EstagioFunilId != item.EstagioFunilId)
        {
            item.EntradaNoEstagioEm = Relogio.Agora;
        }

        item.Nome = novo.Nome;
        item.EstagioFunilId = novo.EstagioFunilId;
        item.EstagioFunil = novo.EstagioFunil;
        item.Fonte = novo.Fonte;
        item.FonteOutro = novo.FonteOutro;
        item.RetornarEm = novo.RetornarEm;
        item.RetornarHora = novo.RetornarHora;
        item.ValorProposta = novo.ValorProposta;
        item.Responsavel = novo.Responsavel;
        item.ServicoProduto = novo.ServicoProduto;
        item.ModeloServicoFunilId = novo.ModeloServicoFunilId;
        item.TipoEvento = novo.TipoEvento;
        item.TipoEventoOutro = novo.TipoEventoOutro;
        item.QuantidadeConvidados = novo.QuantidadeConvidados;
        item.DataPrevista = novo.DataPrevista;
        item.Horarios = novo.Horarios;
        item.HoraConvite = novo.HoraConvite;
        item.HoraCerimonia = novo.HoraCerimonia;
        item.HoraRecepcao = novo.HoraRecepcao;
        item.HoraFesta = novo.HoraFesta;
        item.QuantidadePadrinhos = novo.QuantidadePadrinhos;
        item.QuantidadeDamas = novo.QuantidadeDamas;
        item.LocalCerimonia = novo.LocalCerimonia;
        item.EnderecoCerimonia = novo.EnderecoCerimonia;
        item.CepCerimonia = novo.CepCerimonia;
        item.PaisCerimonia = novo.PaisCerimonia;
        item.NumeroCerimonia = novo.NumeroCerimonia;
        item.BairroCerimonia = novo.BairroCerimonia;
        item.LocalRecepcao = novo.LocalRecepcao;
        item.EnderecoRecepcao = novo.EnderecoRecepcao;
        item.CepRecepcao = novo.CepRecepcao;
        item.PaisRecepcao = novo.PaisRecepcao;
        item.NumeroRecepcao = novo.NumeroRecepcao;
        item.BairroRecepcao = novo.BairroRecepcao;
        item.EstadoRecepcao = novo.EstadoRecepcao;
        item.CidadeRecepcao = novo.CidadeRecepcao;
        item.Uf = novo.Uf;
        item.Cidade = novo.Cidade;
        item.MotivoDescarte = novo.MotivoDescarte;
        if (pedido.Contratante is not null)
        {
            // Sem o bloco no pedido, os dados do contratante ficam como estão.
            ContratanteRegras.Aplicar(item, ContratanteRegras.Ler(novo));
        }

        if (item.EstagioFunil?.Tipo == TipoEstagioFunil.Descartado)
        {
            item.LimparDadosSensiveis();
        }

        item.Contatos.Clear();
        foreach (var contato in novo.Contatos)
        {
            dados.AdicionarContatoOportunidade(contato);
            item.Contatos.Add(contato);
        }

        await dados.SalvarNegocioAsync(ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(item));
    }

    public async Task<Resultado<OportunidadeLeitura>> MoverAsync(
        Guid contaId,
        Guid id,
        MoverOportunidade pedido,
        CancellationToken ct)
    {
        var item = await dados.ObterOportunidadeAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var estagio = ResolverEstagio(await dados.ListarEstagiosFunilAsync(contaId, ct), pedido.Estagio);
        if (estagio is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Informe o estágio.");
        }

        if (estagio.Tipo == TipoEstagioFunil.Descartado)
        {
            var motivo = Domain.Comum.Texto.Limpo(pedido.MotivoDescarte);
            if (motivo is null)
            {
                return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Informe o motivo do descarte.");
            }

            item.MotivoDescarte = motivo;
        }
        else
        {
            item.MotivoDescarte = null;
        }

        ColocarNoEstagio(item, estagio);
        if (estagio.Tipo == TipoEstagioFunil.Descartado)
        {
            // Lead descartado não guarda CPF/CNPJ, nascimento nem endereço (SPEC-049 §8).
            item.LimparDadosSensiveis();
        }

        await dados.SalvarNegocioAsync(ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(item));
    }

    /// <summary>
    /// Fecha o negócio: liga o lead a um cliente da conta e o coloca em Contratado.
    /// </summary>
    public async Task<Resultado<OportunidadeLeitura>> VincularClienteAsync(
        Guid contaId,
        Guid id,
        VincularClienteOportunidade pedido,
        CancellationToken ct)
    {
        var item = await dados.ObterOportunidadeAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (pedido.ClienteId is not Guid clienteId)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Informe o cliente.");
        }

        if (await dados.ObterClienteAsync(contaId, clienteId, ct) is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Cliente inválido.");
        }

        item.ClienteId = clienteId;
        item.MotivoDescarte = null;
        var estagios = await dados.ListarEstagiosFunilAsync(contaId, ct);
        ColocarNoEstagio(item, estagios.Single(e => e.Tipo == TipoEstagioFunil.Contratado));

        await dados.SalvarNegocioAsync(ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(item));
    }

    /// <summary>Marca ou limpa a data de retorno do lead (SPEC-031 §6.3).</summary>
    public async Task<Resultado<OportunidadeLeitura>> MarcarRetornoAsync(
        Guid contaId,
        Guid id,
        RetornoOportunidade pedido,
        CancellationToken ct)
    {
        var item = await dados.ObterOportunidadeAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (pedido.Hora is not null && pedido.Data is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Informe a data do retorno.");
        }

        item.RetornarEm = pedido.Data;
        item.RetornarHora = pedido.Data is null ? null : pedido.Hora;
        await dados.SalvarNegocioAsync(ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(item));
    }

    /// <summary>
    /// Outros leads e clientes da conta com o mesmo telefone (só os dígitos) ou e-mail (SPEC-031 §6.5).
    /// Só avisa: quem decide gravar é a dona.
    /// </summary>
    public async Task<IReadOnlyList<ContatoRepetidoLeitura>> ContatoRepetidoAsync(
        Guid contaId,
        IEnumerable<string?> telefones,
        IEnumerable<string?> emails,
        Guid? ignorar,
        CancellationToken ct)
    {
        var fones = telefones.Select(ContatoNormalizado.Telefone).OfType<string>().ToHashSet();
        var mails = emails.Select(ContatoNormalizado.Email).OfType<string>().ToHashSet();
        if (fones.Count == 0 && mails.Count == 0)
        {
            return [];
        }

        var contatos = await dados.ListarContatosDaContaAsync(contaId, ct);
        return contatos
            .Where(c => c.Id != ignorar)
            .Where(c =>
                c.Telefones.Select(ContatoNormalizado.Telefone).Any(t => t is not null && fones.Contains(t)) ||
                (ContatoNormalizado.Email(c.Email) is string email && mails.Contains(email)))
            .GroupBy(c => (c.Tipo, c.Id))
            .Select(g => new ContatoRepetidoLeitura(g.Key.Tipo, g.Key.Id, g.First().Nome, g.First().Estagio))
            .OrderBy(c => c.Tipo == "cliente" ? 1 : 0)
            .ThenBy(c => c.Nome)
            .ToArray();
    }

    /// <param name="soCriadoPor">Quando informado (assistente), só exclui o que ele mesmo criou (SPEC-032 §18, passo 1).</param>
    public async Task<Resultado<bool>> ExcluirAsync(Guid contaId, Guid id, CancellationToken ct, string? soCriadoPor = null)
    {
        var item = await dados.ObterOportunidadeAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<bool>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (soCriadoPor is not null && item.CriadoPor != soCriadoPor)
        {
            return Resultado<bool>.Erro(Codigos.Proibido, "Você só pode excluir o que criou.");
        }

        await dados.RemoverOportunidadeAsync(item, ct);
        return Resultado<bool>.Sucesso(true);
    }

    public async Task<Resultado<OportunidadeLeitura>> CriarLeadPublicoAsync(
        Guid contaId,
        LeadPublicoPedido pedido,
        CancellationToken ct)
    {
        var contatoNome = Domain.Comum.Texto.Limpo(pedido.ContatoNome) ?? Domain.Comum.Texto.Limpo(pedido.Nome);
        if (contatoNome is null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Informe o nome e o contato.");
        }

        if (Longo(pedido.Nome, LeadPublicoPedido.MaxNome) || Longo(pedido.ContatoNome, LeadPublicoPedido.MaxNome)
            || Longo(pedido.Cidade, LeadPublicoPedido.MaxNome)
            || Longo(pedido.Telefone, LeadPublicoPedido.MaxContato) || Longo(pedido.Email, LeadPublicoPedido.MaxContato)
            || Longo(pedido.Fonte, LeadPublicoPedido.MaxContato) || Longo(pedido.TipoEvento, LeadPublicoPedido.MaxContato)
            || Longo(pedido.Uf, 2))
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Algum campo passou do tamanho permitido.");
        }

        TipoEvento? tipo = null;
        if (!string.IsNullOrWhiteSpace(pedido.TipoEvento))
        {
            if (!Enum.TryParse<TipoEvento>(pedido.TipoEvento, true, out var lido) || !Enum.IsDefined(lido))
            {
                return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Tipo de evento inválido.");
            }

            tipo = lido;
        }

        var (tipoOutro, erroTipoOutro) = TipoEventoTexto.Ler(tipo, pedido.TipoEventoOutro);
        if (erroTipoOutro is not null)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, erroTipoOutro);
        }

        if (pedido.QuantidadeConvidados is < 0)
        {
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Validacao, "Número de convidados inválido.");
        }

        // O cliente não escolhe o nome da oportunidade: ela nasce como "Casamento Marina".
        var nome = Domain.Comum.Texto.Limpo(pedido.Nome)
            ?? (tipo is null ? contatoNome : $"{TipoEventoTexto.Rotulo(tipo, tipoOutro)} {contatoNome}");

        var agora = Relogio.Agora;
        var estagios = await dados.ListarEstagiosFunilAsync(contaId, ct);
        if (!estagios.Any(e => e.Tipo == TipoEstagioFunil.Aberto))
        {
            // Conta inexistente (ou sem funil): 404, não 500.
            return Resultado<OportunidadeLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var primeiro = PrimeiroAberto(estagios);
        var item = new Oportunidade
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            Nome = nome,
            EstagioFunilId = primeiro.Id,
            EstagioFunil = primeiro,
            Fonte = OrigensFunil.FormularioSite,
            TipoEvento = tipo,
            TipoEventoOutro = tipoOutro,
            DataPrevista = pedido.DataPrevista,
            QuantidadeConvidados = pedido.QuantidadeConvidados,
            Cidade = Domain.Comum.Texto.Limpo(pedido.Cidade),
            Uf = Domain.Comum.Texto.Limpo(pedido.Uf)?.ToUpperInvariant(),
            Responsavel = contaId.ToString(),
            CriadoEm = agora,
            EntradaNoEstagioEm = agora,
            Contatos =
            [
                new ContatoOportunidade
                {
                    Id = Guid.NewGuid(),
                    Nome = contatoNome,
                    Telefone = Domain.Comum.Texto.Limpo(pedido.Telefone),
                    Email = Domain.Comum.Texto.Limpo(pedido.Email),
                },
            ],
        };
        item.Contatos[0].OportunidadeId = item.Id;
        item.ContatoRepetido = (await ContatoRepetidoAsync(contaId, [item.Contatos[0].Telefone], [item.Contatos[0].Email], null, ct)).Count > 0;
        await dados.InserirOportunidadeAsync(item, ct);
        return Resultado<OportunidadeLeitura>.Sucesso(Ler(item));
    }

    public Task<IReadOnlyDictionary<string, string>> NomesResponsaveisAsync(Guid contaId, CancellationToken ct) =>
        dados.NomesResponsaveisAsync(contaId, ct);

    /// <summary>Nome do responsável; valores que não são id (texto digitado antes) saem como estão.</summary>
    public static string NomeResponsavel(IReadOnlyDictionary<string, string> nomes, string? valor) =>
        valor is not null && nomes.TryGetValue(valor, out var nome) ? nome : valor ?? "";

    public async Task<ChecagemDataLeitura> ChecarDataAsync(Guid contaId, DateOnly data, CancellationToken ct) =>
        new(await dados.TemCompromissoNaDataAsync(contaId, data, ct));

    public async Task<IReadOnlyList<FunilEstagio>> ContarPorEstagioAsync(Guid contaId, CancellationToken ct)
    {
        var estagios = EstagiosFunil.Ordenar(await dados.ListarEstagiosFunilAsync(contaId, ct));
        var contagens = await dados.ContarOportunidadesPorEstagioAsync(contaId, ct);
        return estagios.Select(estagio =>
        {
            var item = contagens.FirstOrDefault(c => c.EstagioFunilId == estagio.Id);
            return new FunilEstagio(
                estagio.Nome,
                item?.Quantidade ?? 0,
                item?.Valor ?? 0,
                estagio.Id,
                estagio.Cor,
                estagio.Tipo.ToString());
        }).ToArray();
    }

    /// <summary>Primeiro estágio aberto: onde nasce o lead público e o do RSVP.</summary>
    private static bool Longo(string? valor, int maximo) => valor is not null && valor.Trim().Length > maximo;

    internal static EstagioFunil PrimeiroAberto(IEnumerable<EstagioFunil> estagios) =>
        EstagiosFunil.Ordenar(estagios).First(e => e.Tipo == TipoEstagioFunil.Aberto);

    internal static void ColocarNoEstagio(Oportunidade item, EstagioFunil estagio)
    {
        if (item.EstagioFunilId != estagio.Id)
        {
            item.EntradaNoEstagioEm = Relogio.Agora;
        }

        item.EstagioFunilId = estagio.Id;
        item.EstagioFunil = estagio;
    }

    /// <summary>Aceita o id do estágio, o nome dele ou o nome antigo do enum.</summary>
    internal static EstagioFunil? ResolverEstagio(IReadOnlyList<EstagioFunil> estagios, string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return null;
        }

        var texto = valor.Trim();
        if (Guid.TryParse(texto, out var id))
        {
            return estagios.FirstOrDefault(e => e.Id == id);
        }

        var porNome = estagios.FirstOrDefault(e => string.Equals(e.Nome, texto, StringComparison.OrdinalIgnoreCase));
        if (porNome is not null)
        {
            return porNome;
        }

        return texto.ToLowerInvariant() switch
        {
            "contatoinicial" => estagios.FirstOrDefault(e => e.Nome == EstagiosFunil.NomeContatoInicial),
            "orcamentoenviado" => estagios.FirstOrDefault(e => e.Nome == EstagiosFunil.NomeOrcamentoEnviado),
            "contratado" => estagios.FirstOrDefault(e => e.Tipo == TipoEstagioFunil.Contratado),
            "descartado" => estagios.FirstOrDefault(e => e.Tipo == TipoEstagioFunil.Descartado),
            _ => null,
        };
    }

    private async Task<Resultado<Oportunidade>> MontarAsync(
        Guid contaId,
        Guid id,
        SalvarOportunidade pedido,
        Oportunidade? existente,
        CancellationToken ct)
    {
        var nome = Domain.Comum.Texto.Limpo(pedido.Nome);
        if (nome is null)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Informe o nome da oportunidade.");
        }

        var estagio = ResolverEstagio(await dados.ListarEstagiosFunilAsync(contaId, ct), pedido.Estagio);
        if (estagio is null)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Informe o estágio.");
        }

        var contatos = (pedido.Contatos ?? [])
            .Select(contato => new ContatoOportunidade
            {
                Id = Guid.NewGuid(),
                OportunidadeId = id,
                Nome = Domain.Comum.Texto.Limpo(contato.Nome) ?? "",
                Telefone = Domain.Comum.Texto.Limpo(contato.Telefone),
                Email = Domain.Comum.Texto.Limpo(contato.Email),
                Contratante = contato.Contratante,
            })
            .Where(contato => !string.IsNullOrWhiteSpace(contato.Nome))
            .ToList();
        if (contatos.Count == 0)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Informe ao menos um contato.");
        }

        if (contatos.Count(contato => contato.Contratante) > 1)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Marque só um contato como contratante.");
        }

        ContratanteDados? contratante = null;
        if (pedido.Contratante is not null)
        {
            var normalizado = ContratanteRegras.Normalizar(pedido.Contratante, Relogio.Hoje.AddDays(1));
            if (!normalizado.Ok)
            {
                return Resultado<Oportunidade>.Erro(normalizado.Falha!.Codigo, normalizado.Falha.Mensagem);
            }

            contratante = normalizado.Valor;
        }

        if (pedido.ValorProposta is < 0)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, "O valor não pode ser negativo.");
        }

        if (estagio.Tipo == TipoEstagioFunil.Descartado)
        {
            var motivo = Domain.Comum.Texto.Limpo(pedido.MotivoDescarte);
            if (motivo is null)
            {
                return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Informe o motivo do descarte.");
            }
        }

        string? servicoProduto = Domain.Comum.Texto.Limpo(pedido.ServicoProduto);
        Guid? modeloServicoId = pedido.ModeloServicoFunilId;
        if (modeloServicoId is Guid modeloId)
        {
            var modelo = await dados.ObterModeloServicoFunilAsync(contaId, modeloId, ct);
            if (modelo is null)
            {
                return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Serviço/produto inválido.");
            }

            servicoProduto ??= modelo.Nome;
        }

        var fonte = Domain.Comum.Texto.Limpo(pedido.Fonte);
        string? fonteOutro = null;
        if (fonte is not null)
        {
            fonte = OrigensFunil.Item(fonte);
            if (fonte is null)
            {
                return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Escolha a origem na lista.");
            }

            if (fonte == OrigensFunil.Outro)
            {
                fonteOutro = Domain.Comum.Texto.Limpo(pedido.FonteOutro);
                if (fonteOutro is null)
                {
                    return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Conte de onde veio o contato.");
                }
            }
        }

        if (pedido.RetornarHora is not null && pedido.RetornarEm is null)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Informe a data do retorno.");
        }

        TipoEvento? tipo = null;
        if (!string.IsNullOrWhiteSpace(pedido.TipoEvento))
        {
            if (!Enum.TryParse<TipoEvento>(pedido.TipoEvento, true, out var lido) || !Enum.IsDefined(lido))
            {
                return Resultado<Oportunidade>.Erro(Codigos.Validacao, "Tipo de evento inválido.");
            }

            tipo = lido;
        }

        var (tipoOutro, erroTipoOutro) = TipoEventoTexto.Ler(tipo, pedido.TipoEventoOutro);
        if (erroTipoOutro is not null)
        {
            return Resultado<Oportunidade>.Erro(Codigos.Validacao, erroTipoOutro);
        }

        var montada = new Oportunidade
        {
            Id = id,
            ContaId = contaId,
            Nome = nome,
            EstagioFunilId = estagio.Id,
            EstagioFunil = estagio,
            Fonte = fonte,
            FonteOutro = fonteOutro,
            RetornarEm = pedido.RetornarEm,
            RetornarHora = pedido.RetornarEm is null ? null : pedido.RetornarHora,
            ValorProposta = pedido.ValorProposta,
            Responsavel = Domain.Comum.Texto.Limpo(pedido.Responsavel) ?? contaId.ToString(),
            ServicoProduto = servicoProduto,
            ModeloServicoFunilId = modeloServicoId,
            TipoEvento = tipo,
            TipoEventoOutro = tipoOutro,
            QuantidadeConvidados = pedido.QuantidadeConvidados,
            DataPrevista = pedido.DataPrevista,
            Horarios = Domain.Comum.Texto.Limpo(pedido.Horarios),
            HoraConvite = pedido.HoraConvite,
            HoraCerimonia = pedido.HoraCerimonia,
            HoraRecepcao = pedido.HoraRecepcao,
            HoraFesta = pedido.HoraFesta,
            QuantidadePadrinhos = pedido.QuantidadePadrinhos,
            QuantidadeDamas = pedido.QuantidadeDamas,
            LocalCerimonia = Domain.Comum.Texto.Limpo(pedido.LocalCerimonia),
            EnderecoCerimonia = Domain.Comum.Texto.Limpo(pedido.EnderecoCerimonia),
            CepCerimonia = Domain.Comum.Texto.Limpo(pedido.CepCerimonia),
            PaisCerimonia = Domain.Comum.Texto.Limpo(pedido.PaisCerimonia),
            NumeroCerimonia = Domain.Comum.Texto.Limpo(pedido.NumeroCerimonia),
            BairroCerimonia = Domain.Comum.Texto.Limpo(pedido.BairroCerimonia),
            LocalRecepcao = Domain.Comum.Texto.Limpo(pedido.LocalRecepcao),
            EnderecoRecepcao = Domain.Comum.Texto.Limpo(pedido.EnderecoRecepcao),
            CepRecepcao = Domain.Comum.Texto.Limpo(pedido.CepRecepcao),
            PaisRecepcao = Domain.Comum.Texto.Limpo(pedido.PaisRecepcao),
            NumeroRecepcao = Domain.Comum.Texto.Limpo(pedido.NumeroRecepcao),
            BairroRecepcao = Domain.Comum.Texto.Limpo(pedido.BairroRecepcao),
            EstadoRecepcao = Domain.Comum.Texto.Limpo(pedido.EstadoRecepcao),
            CidadeRecepcao = Domain.Comum.Texto.Limpo(pedido.CidadeRecepcao),
            Uf = Domain.Comum.Texto.Limpo(pedido.Uf),
            Cidade = Domain.Comum.Texto.Limpo(pedido.Cidade),
            MotivoDescarte = estagio.Tipo == TipoEstagioFunil.Descartado
                ? Domain.Comum.Texto.Limpo(pedido.MotivoDescarte)
                : null,
            CriadoEm = existente?.CriadoEm ?? Relogio.Agora,
            EntradaNoEstagioEm = existente?.EntradaNoEstagioEm ?? Relogio.Agora,
            Contatos = contatos,
        };
        if (contratante is not null)
        {
            ContratanteRegras.Aplicar(montada, contratante);
        }

        return Resultado<Oportunidade>.Sucesso(montada);
    }

    internal static OportunidadeLeitura Ler(Oportunidade item) => Ler(item, null);

    internal static OportunidadeLeitura Ler(Oportunidade item, PropostaResumo? proposta)
    {
        // SPEC-031 §6.7: o texto livre antigo é convertido nos quatro campos ao ler; ao salvar, o texto some.
        var antigos = item.HoraConvite is null && item.HoraCerimonia is null && item.HoraRecepcao is null && item.HoraFesta is null
            ? HorariosTexto.Interpretar(item.Horarios)
            : new QuatroHorarios(null, null, null, null);
        var horarios = new QuatroHorarios(
            item.HoraConvite ?? antigos.Convite,
            item.HoraCerimonia ?? antigos.Cerimonia,
            item.HoraRecepcao ?? antigos.Recepcao,
            item.HoraFesta ?? antigos.Festa);
        return new(
            item.Id,
            item.Nome,
            item.EstagioFunil?.Nome ?? "",
            item.Fonte,
            item.ValorProposta,
            item.Responsavel,
            item.ServicoProduto,
            item.ModeloServicoFunilId,
            item.TipoEvento?.ToString(),
            item.QuantidadeConvidados,
            item.DataPrevista,
            item.Horarios,
            item.QuantidadePadrinhos,
            item.QuantidadeDamas,
            item.LocalCerimonia,
            item.EnderecoCerimonia,
            item.CepCerimonia,
            item.PaisCerimonia,
            item.NumeroCerimonia,
            item.BairroCerimonia,
            item.LocalRecepcao,
            item.EnderecoRecepcao,
            item.CepRecepcao,
            item.PaisRecepcao,
            item.NumeroRecepcao,
            item.BairroRecepcao,
            item.EstadoRecepcao,
            item.CidadeRecepcao,
            item.Uf,
            item.Cidade,
            item.MotivoDescarte,
            item.CriadoEm,
            item.EntradaNoEstagioEm,
            item.Contatos.Select(c => new ContatoOportunidadeLeitura(c.Id, c.Nome, c.Telefone, c.Email, c.Contratante)).ToArray(),
            item.ClienteId,
            item.EstagioFunilId,
            item.EstagioFunil?.Tipo.ToString() ?? "",
            item.FonteOutro,
            item.RetornarEm,
            item.RetornarHora,
            item.ContatoRepetido,
            proposta,
            horarios.Convite,
            horarios.Cerimonia,
            horarios.Recepcao,
            horarios.Festa,
            item.CriadoPor,
            ContratanteRegras.Ler(item),
            ContratanteRegras.Faltando(ContratanteRegras.Ler(item)).Count == 0,
            item.EventoId,
            item.TipoEventoOutro);
    }
}
