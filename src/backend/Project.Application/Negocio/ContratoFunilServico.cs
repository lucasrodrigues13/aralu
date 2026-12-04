using Project.Application.Arquivos;
using Project.Application.Comum;
using Project.Domain.Clientes;
using Project.Domain.Contratos;
using Project.Domain.Dinheiro;
using Project.Domain.Funil;

namespace Project.Application.Negocio;

public sealed record ContratoFunilLeitura(
    Guid Id,
    Guid OportunidadeId,
    string OportunidadeNome,
    string Conteudo,
    string Situacao,
    DateTimeOffset CriadoEm,
    DateTimeOffset? EnviadoEm,
    DateTimeOffset? AssinadoEm,
    Guid? ModeloId,
    string? CriadoPor = null,
    IReadOnlyList<ParcelaContratoLeitura>? Parcelas = null,
    decimal ValorTotal = 0,
    decimal Recebido = 0,
    decimal Saldo = 0,
    string? OportunidadeTelefone = null,
    string? ChavePix = null,
    Guid? LogoArquivoId = null,
    Guid? FundoArquivoId = null,
    Guid? DocumentoArquivoId = null,
    bool Lancado = false,
    Guid? EventoId = null,
    ComprovantePagamentoLeitura? ArquivoAssinado = null);

/// <summary>
/// Nova cobrança da Gestão Financeira (SPEC-071): o cliente (existente ou novo), o evento opcional, o valor total e o parcelamento.
/// <c>Parcelamento.SubstituirPagamentos</c> é ignorado.
/// </summary>
public sealed record PedidoCobranca(Guid? ClienteId, ClienteRapido? ClienteNovo, Guid? EventoId, decimal? ValorTotal, PedidoParcelas? Parcelamento);

public sealed record SalvarContratoFunil(Guid? OportunidadeId, string? Conteudo, Guid? ModeloId);

/// <summary>Modelo de contrato da tela única "Modelos de Contrato" (SPEC-039), como o contrato do funil o enxerga.</summary>
public sealed record ModeloParaContratoFunil(Guid Id, string Nome, string Texto, string Formato = FormatoModelo.Texto);

/// <summary>Contratos das oportunidades. O modelo vem da tela única de modelos de contrato (SPEC-039).</summary>
public sealed class ContratoFunilServico(IDados dados, IDadosContrato modelos, IArmazenamentoArquivo? arquivos = null)
{
    /// <summary>Modelos da conta para escolher ao criar o contrato (a assistente também escolhe, sem abrir a tela de modelos).</summary>
    public async Task<IReadOnlyList<ModeloParaContratoFunil>> ModelosAsync(Guid contaId, CancellationToken ct) =>
        (await modelos.ListarAsync(contaId, ct))
            .OrderBy(item => item.Nome, StringComparer.CurrentCultureIgnoreCase)
            .Select(item => new ModeloParaContratoFunil(item.Id, item.Nome, item.Texto, item.Formato))
            .ToArray();

    public async Task<IReadOnlyList<ContratoFunilLeitura>> ListarAsync(
        Guid contaId,
        string? situacao,
        string? busca,
        DateOnly? criadoDe,
        DateOnly? criadoAte,
        CancellationToken ct)
    {
        SituacaoContratoFunil? filtro = null;
        if (!string.IsNullOrWhiteSpace(situacao) &&
            Enum.TryParse<SituacaoContratoFunil>(situacao, true, out var lido) &&
            Enum.IsDefined(lido))
        {
            filtro = lido;
        }

        var itens = await dados.ListarContratosFunilAsync(contaId, filtro, busca, criadoDe, criadoAte, ct);
        var nomes = await dados.NomesOportunidadesAsync(contaId, itens.Select(i => i.OportunidadeId), ct);
        var eventos = await dados.EventosDasOportunidadesAsync(contaId, itens.Select(i => i.OportunidadeId), ct);
        return itens.Select(item => Ler(item, nomes.GetValueOrDefault(item.OportunidadeId, ""), eventos.TryGetValue(item.OportunidadeId, out var evento) ? evento : null)).ToArray();
    }

    public async Task<Resultado<ContratoFunilLeitura>> ObterAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var nomes = await dados.NomesOportunidadesAsync(contaId, [item.OportunidadeId], ct);
        return Resultado<ContratoFunilLeitura>.Sucesso(await LerComDetalheAsync(contaId, item, nomes.GetValueOrDefault(item.OportunidadeId, ""), ct));
    }

    /// <summary>Maior valor que cabe em numeric(12,2).</summary>
    private const decimal ValorMaximoLancado = 9_999_999_999.99m;

    private const string IndisponivelNaCobranca = "Este cliente ou evento não está mais disponível. Escolha outro.";

    /// <summary>
    /// Lança os honorários de um cliente direto na Gestão Financeira, sem orçamento aprovado nem texto de contrato (SPEC-071).
    /// Cria por trás, numa gravação só, o que o modelo exige: cliente novo (se pedido), oportunidade em Contratado (ou a que o
    /// evento já tem), o contrato com o valor lançado e as parcelas do gerador de sempre. Não chama o Asaas: é só registro.
    /// </summary>
    /// <param name="liberados">Eventos da assistente restrita; nulo quando vê todos. O id do evento vem no corpo, não na rota.</param>
    public async Task<Resultado<ContratoFunilLeitura>> LancarAsync(
        Guid contaId,
        PedidoCobranca pedido,
        string? criadoPor,
        IReadOnlySet<Guid>? liberados,
        CancellationToken ct)
    {
        if ((pedido.ClienteId is null) == (pedido.ClienteNovo is null))
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Escolha um cliente da conta ou cadastre um novo, não os dois.");
        }

        if (pedido.ValorTotal is not decimal bruto || bruto <= 0)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Informe o valor total da cobrança, maior que zero.");
        }

        var valor = Math.Round(bruto, 2, MidpointRounding.AwayFromZero);
        if (valor <= 0 || valor > ValorMaximoLancado)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "O valor total passa do limite permitido.");
        }

        var parcelas = ParcelasDosDocumentos.Gerar(valor, pedido.Parcelamento ?? new PedidoParcelas(null, null, false, null, null, null));
        if (!parcelas.Ok)
        {
            return Resultado<ContratoFunilLeitura>.Erro(parcelas.Falha!.Codigo, parcelas.Falha.Mensagem);
        }

        Cliente? clienteNovo = null;
        Cliente cliente;
        if (pedido.ClienteNovo is not null)
        {
            var montado = EventoServico.MontarClienteRapido(contaId, pedido.ClienteNovo);
            if (!montado.Ok)
            {
                return Resultado<ContratoFunilLeitura>.Erro(montado.Falha!.Codigo, montado.Falha.Mensagem);
            }

            clienteNovo = montado.Valor!;
            cliente = clienteNovo;
        }
        else
        {
            var existente = await dados.ObterClienteAsync(contaId, pedido.ClienteId!.Value, ct);
            if (existente is null)
            {
                return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, IndisponivelNaCobranca);
            }

            cliente = existente;
        }

        Domain.Eventos.Evento? evento = null;
        if (pedido.EventoId is Guid eventoId)
        {
            evento = await dados.ObterEventoAsync(contaId, eventoId, ct);
            if (evento is null || (liberados is not null && !liberados.Contains(eventoId)))
            {
                return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, IndisponivelNaCobranca);
            }

            if (evento.Situacao != Domain.Eventos.SituacaoEvento.EmAndamento)
            {
                return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Este evento já foi concluído ou cancelado. Escolha outro ou lance sem evento.");
            }
        }

        var agora = Relogio.Agora;
        var oportunidade = evento is null ? null : await dados.OportunidadeDoEventoAsync(contaId, evento.Id, ct);
        Oportunidade? oportunidadeNova = null;
        if (oportunidade is null)
        {
            var estagios = await dados.ListarEstagiosFunilAsync(contaId, ct);
            var contratado = estagios.FirstOrDefault(item => item.Tipo == TipoEstagioFunil.Contratado);
            if (contratado is null)
            {
                return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
            }

            oportunidadeNova = new Oportunidade
            {
                Id = Guid.NewGuid(),
                ContaId = contaId,
                Nome = evento?.Nome ?? cliente.Nome,
                EstagioFunilId = contratado.Id,
                ValorProposta = valor,
                Responsavel = contaId.ToString(),
                TipoEvento = evento?.Tipo,
                DataPrevista = evento?.Data,
                ClienteId = cliente.Id,
                EventoId = evento?.Id,
                CriadoEm = agora,
                CriadoPor = criadoPor,
                EntradaNoEstagioEm = agora,
            };
            // O contato com o celular é o que o "Cobrar" lê para abrir o WhatsApp.
            oportunidadeNova.Contatos.Add(new ContatoOportunidade
            {
                Id = Guid.NewGuid(),
                ContaId = contaId,
                OportunidadeId = oportunidadeNova.Id,
                Nome = cliente.Nome,
                Telefone = Domain.Comum.Texto.Limpo(cliente.Celular),
                Email = Domain.Comum.Texto.Limpo(cliente.Email),
            });
            oportunidade = oportunidadeNova;
        }
        else if (oportunidade.ClienteId is null)
        {
            oportunidade.ClienteId = cliente.Id;
        }

        var contrato = new ContratoFunil
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            OportunidadeId = oportunidade.Id,
            Conteudo = "",
            Situacao = SituacaoContratoFunil.EmAndamento,
            CriadoEm = agora,
            CriadoPor = criadoPor,
            ValorLancado = valor,
            Parcelas = parcelas.Valor!
                .Select(parcela => new ParcelaContrato
                {
                    Id = Guid.NewGuid(),
                    ContaId = contaId,
                    Numero = parcela.Numero,
                    Vencimento = parcela.Vencimento,
                    Valor = parcela.Valor,
                    Entrada = parcela.Entrada,
                })
                .ToList(),
        };
        foreach (var parcela in contrato.Parcelas)
        {
            parcela.ContratoFunilId = contrato.Id;
        }

        if (!await dados.InserirCobrancaAsync(clienteNovo, oportunidadeNova, contrato, ct))
        {
            // Dois pedidos ao mesmo tempo no mesmo evento sem oportunidade (card #122): vale o primeiro, este não grava nada.
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Conflito, "Outra cobrança deste evento acabou de ser lançada. Confira a lista antes de lançar de novo.");
        }
        return Resultado<ContratoFunilLeitura>.Sucesso(Ler(contrato, oportunidade.Nome, oportunidade.EventoId));
    }

    public async Task<Resultado<ContratoFunilLeitura>> CriarAsync(Guid contaId, SalvarContratoFunil pedido, CancellationToken ct, string? criadoPor = null)
    {
        if (pedido.OportunidadeId is not Guid oportunidadeId ||
            await dados.ObterOportunidadeAsync(contaId, oportunidadeId, ct) is not { } oportunidade)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Informe a oportunidade.");
        }

        // Só gera com orçamento aprovado e dados do contratante completos (SPEC-050 §6.1).
        var aprovado = await dados.OrcamentoAprovadoDaOportunidadeAsync(contaId, oportunidadeId, ct);
        if (aprovado is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(
                Codigos.Validacao,
                "Esta oportunidade ainda não tem orçamento aprovado. Aprove o orçamento antes de gerar o contrato.");
        }

        var cliente = oportunidade.ClienteId is Guid clienteId ? await dados.ObterClienteAsync(contaId, clienteId, ct) : null;
        var contratante = ContratoPreenchimento.Contratante(oportunidade, cliente);
        var faltam = ContratanteRegras.Faltando(contratante);
        if (faltam.Count > 0)
        {
            return Resultado<ContratoFunilLeitura>.Erro(
                Codigos.Validacao,
                $"Faltam dados do contratante para gerar o contrato: {string.Join(", ", faltam)}. Preencha na oportunidade ou no cadastro do cliente.");
        }

        var conteudo = HtmlSeguro.LimparRico(pedido.Conteudo);
        Guid? modeloId = pedido.ModeloId;
        Guid? logoId = null;
        Guid? fundoId = null;
        ContratoConta? modeloWord = null;
        if (modeloId is Guid mid)
        {
            var modelo = await modelos.ObterAsync(contaId, mid, ct);
            if (modelo is null)
            {
                return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Modelo inválido.");
            }

            if (modelo.Formato == FormatoModelo.Word)
            {
                // O Word é o próprio documento: o texto digitado não vale, o contrato sai do .docx do modelo.
                modeloWord = modelo;
                conteudo = modelo.Texto;
            }

            conteudo ??= modelo.Texto;
            logoId = modelo.LogoArquivoId;
            fundoId = modelo.FundoArquivoId;
        }

        if (conteudo is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Informe o conteúdo do contrato.");
        }

        var perfil = await dados.ObterPerfilAsync(contaId, ct);
        var hoje = Relogio.Hoje;
        var valores = ContratoPreenchimento.Valores(contratante, oportunidade, perfil, aprovado, hoje);
        conteudo = Mesclagem.Preencher(conteudo, valores, html: HtmlSeguro.EhHtml(conteudo));
        Guid? documentoId = null;
        if (modeloWord is not null)
        {
            var gerado = await GerarWordAsync(contaId, modeloWord, valores, oportunidade.Nome, ct);
            if (!gerado.Ok)
            {
                return Resultado<ContratoFunilLeitura>.Erro(gerado.Falha!.Codigo, gerado.Falha.Mensagem);
            }

            documentoId = gerado.Valor.Id;
            conteudo = gerado.Valor.Texto;
            logoId = null;
            fundoId = null;
        }

        var item = new ContratoFunil
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            OportunidadeId = oportunidadeId,
            Conteudo = conteudo,
            Situacao = SituacaoContratoFunil.EmAndamento,
            CriadoEm = Relogio.Agora,
            ModeloId = modeloId,
            LogoArquivoId = logoId,
            FundoArquivoId = fundoId,
            DocumentoArquivoId = documentoId,
            CriadoPor = criadoPor,
            Parcelas = (aprovado?.Parcelas ?? [])
                .OrderBy(parcela => parcela.Numero)
                .Select(parcela => new ParcelaContrato
                {
                    Id = Guid.NewGuid(),
                    Numero = parcela.Numero,
                    Vencimento = parcela.Vencimento,
                    Valor = parcela.Valor,
                    Entrada = parcela.Entrada,
                })
                .ToList(),
        };
        await dados.InserirContratoFunilAsync(item, ct);
        return Resultado<ContratoFunilLeitura>.Sucesso(Ler(item, oportunidade.Nome, oportunidade.EventoId));
    }

    public async Task<Resultado<ContratoFunilLeitura>> AtualizarAsync(
        Guid contaId,
        Guid id,
        SalvarContratoFunil pedido,
        CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (item.Situacao != SituacaoContratoFunil.EmAndamento)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Só contratos em andamento podem ser editados.");
        }

        if (item.DocumentoArquivoId is not null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Este contrato foi gerado de um documento Word: baixe o arquivo para ajustar o texto.");
        }

        var conteudo = HtmlSeguro.LimparRico(pedido.Conteudo);
        if (conteudo is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Informe o conteúdo do contrato.");
        }

        item.Conteudo = conteudo;
        await dados.SalvarNegocioAsync(ct);
        var nomes = await dados.NomesOportunidadesAsync(contaId, [item.OportunidadeId], ct);
        var eventos = await dados.EventosDasOportunidadesAsync(contaId, [item.OportunidadeId], ct);
        return Resultado<ContratoFunilLeitura>.Sucesso(Ler(item, nomes.GetValueOrDefault(item.OportunidadeId, ""), eventos.TryGetValue(item.OportunidadeId, out var evento) ? evento : null));
    }

    public Task<Resultado<ContratoFunilLeitura>> EnviarAsync(Guid contaId, Guid id, CancellationToken ct) =>
        MudarAsync(contaId, id, item =>
        {
            if (item.Situacao != SituacaoContratoFunil.EmAndamento)
            {
                return "Só contratos em andamento podem ser enviados.";
            }

            item.EnviadoEm = Relogio.Agora;
            return null;
        }, ct);

    public Task<Resultado<ContratoFunilLeitura>> AssinarAsync(Guid contaId, Guid id, CancellationToken ct) =>
        MudarAsync(contaId, id, item =>
        {
            if (item.Situacao != SituacaoContratoFunil.EmAndamento)
            {
                return "Só contratos em andamento podem ser assinados.";
            }

            item.Situacao = SituacaoContratoFunil.Assinado;
            item.AssinadoEm = Relogio.Agora;
            return null;
        }, ct);

    /// <summary>
    /// Anexa (ou troca) a cópia assinada por fora da Aralu. No contrato em andamento, anexar também o marca como assinado:
    /// quem guarda o documento assinado já tem a assinatura. A Aralu só guarda o arquivo, sem validar a assinatura.
    /// </summary>
    public async Task<Resultado<ContratoFunilLeitura>> AnexarAssinadoAsync(
        Guid contaId,
        Guid id,
        Stream conteudo,
        string? nomeArquivo,
        CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item is null || arquivos is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (item.Situacao == SituacaoContratoFunil.Cancelado)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Contrato cancelado não recebe o arquivo assinado.");
        }

        var guardado = await arquivos.GuardarDocumentoAsync(conteudo, nomeArquivo, contaId, ct);
        if (!guardado.Ok || guardado.Valor is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(guardado.Falha!.Codigo, guardado.Falha.Mensagem);
        }

        var arquivo = guardado.Valor;
        var anterior = item.AssinadoArquivoId;
        item.AssinadoArquivoId = arquivo.Id;
        item.AssinadoArquivoNome = arquivo.NomeOriginal.Length > 260 ? arquivo.NomeOriginal[..260] : arquivo.NomeOriginal;
        item.AssinadoArquivoTipoConteudo = arquivo.TipoConteudo;
        if (item.Situacao == SituacaoContratoFunil.EmAndamento)
        {
            item.Situacao = SituacaoContratoFunil.Assinado;
            item.AssinadoEm = Relogio.Agora;
        }

        await dados.SalvarNegocioAsync(ct);
        if (anterior is Guid antigo)
        {
            await arquivos.DescartarAsync(antigo, ct);
        }

        return await LerAposMudancaAsync(contaId, item, ct);
    }

    /// <summary>Tira o arquivo assinado e o apaga. A situação do contrato não muda.</summary>
    public async Task<Resultado<ContratoFunilLeitura>> RemoverAssinadoAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item?.AssinadoArquivoId is not Guid arquivoId || arquivos is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        item.AssinadoArquivoId = null;
        item.AssinadoArquivoNome = null;
        item.AssinadoArquivoTipoConteudo = null;
        await dados.SalvarNegocioAsync(ct);
        await arquivos.DescartarAsync(arquivoId, ct);
        return await LerAposMudancaAsync(contaId, item, ct);
    }

    public Task<Resultado<ContratoFunilLeitura>> CancelarAsync(Guid contaId, Guid id, CancellationToken ct) =>
        MudarAsync(contaId, id, item =>
        {
            if (item.Situacao == SituacaoContratoFunil.Cancelado)
            {
                return "Contrato já cancelado.";
            }

            item.Situacao = SituacaoContratoFunil.Cancelado;
            return null;
        }, ct);

    /// <param name="soCriadoPor">Quando informado (assistente), só exclui o que ele mesmo criou (SPEC-032 §18, passo 1).</param>
    public async Task<Resultado<bool>> ExcluirAsync(Guid contaId, Guid id, CancellationToken ct, string? soCriadoPor = null)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<bool>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (soCriadoPor is not null && item.CriadoPor != soCriadoPor)
        {
            return Resultado<bool>.Erro(Codigos.Proibido, "Você só pode excluir o que criou.");
        }

        if (item.Situacao != SituacaoContratoFunil.EmAndamento)
        {
            return Resultado<bool>.Erro(Codigos.Validacao, "Só contratos em andamento podem ser excluídos.");
        }

        await dados.RemoverContratoFunilAsync(item, ct);
        return Resultado<bool>.Sucesso(true);
    }

    private async Task<Resultado<ContratoFunilLeitura>> MudarAsync(
        Guid contaId,
        Guid id,
        Func<ContratoFunil, string?> aplicar,
        CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var erro = aplicar(item);
        if (erro is not null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, erro);
        }

        await dados.SalvarNegocioAsync(ct);
        var nomes = await dados.NomesOportunidadesAsync(contaId, [item.OportunidadeId], ct);
        var eventos = await dados.EventosDasOportunidadesAsync(contaId, [item.OportunidadeId], ct);
        return Resultado<ContratoFunilLeitura>.Sucesso(Ler(item, nomes.GetValueOrDefault(item.OportunidadeId, ""), eventos.TryGetValue(item.OportunidadeId, out var evento) ? evento : null));
    }


    /// <summary>Registra o que o cliente pagou de uma parcela do contrato (SPEC-040; antigo "Recebi").</summary>
    public async Task<Resultado<ContratoFunilLeitura>> ReceberAsync(
        Guid contaId,
        Guid contratoId,
        Guid parcelaId,
        ReceberParcela pedido,
        CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, contratoId, ct);
        var parcela = item?.Parcelas.FirstOrDefault(p => p.Id == parcelaId);
        if (item is null || parcela is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (item.Situacao == SituacaoContratoFunil.Cancelado)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Contrato cancelado.");
        }

        if (pedido.Valor is not decimal valor || valor <= 0)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Informe o valor recebido.");
        }

        if (valor > parcela.Saldo)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "O valor passa do que falta receber nesta parcela.");
        }

        if (pedido.Forma is not FormaPagamento forma || !Enum.IsDefined(forma))
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Escolha a forma de pagamento.");
        }

        if (pedido.Data is not DateOnly data)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Informe a data do recebimento.");
        }

        var recebimento = new RecebimentoParcela
        {
            Id = Guid.NewGuid(),
            ParcelaId = parcela.Id,
            Valor = decimal.Round(valor, 2, MidpointRounding.AwayFromZero),
            Forma = forma,
            Data = data,
            CriadoEm = Relogio.Agora,
        };
        dados.AdicionarRecebimentoParcela(recebimento);
        await dados.SalvarNegocioAsync(ct);
        // Com EF a parcela rastreada já recebe o recebimento ao salvar; somar de novo dobrava o "recebido" (SPEC-040 §6.2).
        if (!parcela.Recebimentos.Contains(recebimento))
        {
            parcela.Recebimentos.Add(recebimento);
        }
        return await LerAposMudancaAsync(contaId, item, ct);
    }

    /// <summary>
    /// Define (ou refaz) o parcelamento do contrato na Gestão Financeira (SPEC-041). O total é o valor do orçamento
    /// aprovado da oportunidade; "à vista" é uma parcela só. Só vale enquanto não há recebimento registrado.
    /// </summary>
    public async Task<Resultado<ContratoFunilLeitura>> DefinirParcelasAsync(Guid contaId, Guid id, PedidoParcelas pedido, CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, id, ct);
        if (item is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (item.Situacao == SituacaoContratoFunil.Cancelado)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Contrato cancelado.");
        }

        if (item.Parcelas.Any(parcela => parcela.Recebimentos.Count > 0))
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Já há recebimento registrado: desfaça os recebimentos antes de refazer o parcelamento.");
        }

        // Cobrança lançada na Gestão Financeira (SPEC-071) usa o valor lançado; o contrato do funil, o do orçamento aprovado.
        var total = item.ValorLancado;
        if (total is null)
        {
            var aprovado = await dados.OrcamentoAprovadoDaOportunidadeAsync(contaId, item.OportunidadeId, ct);
            total = aprovado?.Valor;
        }

        if (total is not decimal valorTotal || valorTotal <= 0)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Este contrato não tem orçamento aprovado com valor para parcelar.");
        }

        var calculadas = ParcelasDosDocumentos.Gerar(valorTotal, pedido);
        if (!calculadas.Ok)
        {
            return Resultado<ContratoFunilLeitura>.Erro(calculadas.Falha!.Codigo, calculadas.Falha.Mensagem);
        }

        var novas = calculadas.Valor!
            .Select(parcela => new ParcelaContrato
            {
                Id = Guid.NewGuid(),
                ContratoFunilId = item.Id,
                Numero = parcela.Numero,
                Vencimento = parcela.Vencimento,
                Valor = parcela.Valor,
                Entrada = parcela.Entrada,
            })
            .ToArray();
        await dados.SubstituirParcelasContratoAsync(item.Id, novas, ct);
        item.Parcelas.Clear();
        item.Parcelas.AddRange(novas);
        return await LerAposMudancaAsync(contaId, item, ct);
    }

    /// <summary>Desfaz o último recebimento da parcela.</summary>
    public async Task<Resultado<ContratoFunilLeitura>> DesfazerRecebimentoAsync(
        Guid contaId,
        Guid contratoId,
        Guid parcelaId,
        CancellationToken ct)
    {
        var item = await dados.ObterContratoFunilAsync(contaId, contratoId, ct);
        var parcela = item?.Parcelas.FirstOrDefault(p => p.Id == parcelaId);
        if (item is null || parcela is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var ultimo = parcela.Recebimentos.OrderByDescending(r => r.CriadoEm).FirstOrDefault();
        if (ultimo is null)
        {
            return Resultado<ContratoFunilLeitura>.Erro(Codigos.Validacao, "Esta parcela não tem recebimento para desfazer.");
        }

        dados.RemoverRecebimentoParcela(ultimo);
        await dados.SalvarNegocioAsync(ct);
        parcela.Recebimentos.Remove(ultimo);
        return await LerAposMudancaAsync(contaId, item, ct);
    }

    private async Task<Resultado<ContratoFunilLeitura>> LerAposMudancaAsync(Guid contaId, ContratoFunil item, CancellationToken ct)
    {
        var nomes = await dados.NomesOportunidadesAsync(contaId, [item.OportunidadeId], ct);
        return Resultado<ContratoFunilLeitura>.Sucesso(
            await LerComDetalheAsync(contaId, item, nomes.GetValueOrDefault(item.OportunidadeId, ""), ct));
    }

    /// <summary>Leitura de um contrato só: traz também o telefone do contato e a chave Pix, que o "Cobrar" usa.</summary>
    private async Task<ContratoFunilLeitura> LerComDetalheAsync(Guid contaId, ContratoFunil item, string oportunidadeNome, CancellationToken ct)
    {
        var oportunidade = await dados.ObterOportunidadeAsync(contaId, item.OportunidadeId, ct);
        var perfil = await dados.ObterPerfilAsync(contaId, ct);
        return Ler(item, oportunidadeNome, oportunidade?.EventoId) with { OportunidadeTelefone = oportunidade?.Contatos.Select(contato => contato.Telefone).FirstOrDefault(telefone => !string.IsNullOrWhiteSpace(telefone)), ChavePix = perfil?.ChavePix };
    }

    private static ContratoFunilLeitura Ler(ContratoFunil item, string oportunidadeNome, Guid? eventoId = null)
    {
        var hoje = Relogio.Hoje;
        return new(
            item.Id,
            item.OportunidadeId,
            oportunidadeNome,
            item.Conteudo,
            item.Situacao.ToString(),
            item.CriadoEm,
            item.EnviadoEm,
            item.AssinadoEm,
            item.ModeloId,
            item.CriadoPor,
            item.Parcelas.OrderBy(parcela => parcela.Numero).Select(parcela => ParcelasDosDocumentos.Ler(parcela, hoje)).ToArray(),
            item.Parcelas.Sum(parcela => parcela.Valor),
            item.Parcelas.Sum(parcela => parcela.Recebido),
            item.Parcelas.Sum(parcela => parcela.Saldo),
            LogoArquivoId: item.LogoArquivoId,
            FundoArquivoId: item.FundoArquivoId,
            DocumentoArquivoId: item.DocumentoArquivoId,
            Lancado: item.ValorLancado is not null,
            EventoId: eventoId,
            ArquivoAssinado: item.AssinadoArquivoId is Guid assinadoId
                ? new ComprovantePagamentoLeitura(
                    assinadoId,
                    item.AssinadoArquivoNome ?? "contrato-assinado",
                    item.AssinadoArquivoTipoConteudo ?? "application/octet-stream")
                : null);
    }

    /// <summary>Preenche o .docx do modelo com os dados reais e guarda o resultado; devolve o arquivo e o texto simples.</summary>
    private async Task<Resultado<(Guid Id, string Texto)>> GerarWordAsync(
        Guid contaId,
        ContratoConta modelo,
        IReadOnlyDictionary<string, string?> valores,
        string oportunidadeNome,
        CancellationToken ct)
    {
        const string falha = "O documento Word do modelo não foi encontrado. Envie o arquivo .docx de novo no modelo.";
        if (arquivos is null || modelo.WordArquivoId is not Guid wordId)
        {
            return Resultado<(Guid, string)>.Erro(Codigos.Validacao, falha);
        }

        byte[] original;
        using (var aberto = await arquivos.AbrirAsync(wordId, contaId, ct))
        {
            if (aberto is null)
            {
                return Resultado<(Guid, string)>.Erro(Codigos.Validacao, falha);
            }

            using var memoria = new MemoryStream();
            await aberto.Conteudo.CopyToAsync(memoria, ct);
            original = memoria.ToArray();
        }

        if (!MesclagemWord.EhDocx(original))
        {
            return Resultado<(Guid, string)>.Erro(Codigos.Validacao, falha);
        }

        var preenchido = MesclagemWord.Preencher(original, valores);
        var nome = $"Contrato - {Domain.Comum.Texto.Limpo(oportunidadeNome) ?? modelo.Nome}.docx";
        var guardado = await arquivos.GuardarWordAsync(new MemoryStream(preenchido), nome, contaId, ct);
        if (!guardado.Ok || guardado.Valor is null)
        {
            return Resultado<(Guid, string)>.Erro(guardado.Falha!.Codigo, guardado.Falha.Mensagem);
        }

        return Resultado<(Guid, string)>.Sucesso((guardado.Valor.Id, MesclagemWord.Texto(preenchido)));
    }
}
