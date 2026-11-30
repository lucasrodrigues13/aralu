using Project.Application.Cep;
using Project.Application.Comum;
using Project.Domain.Clientes;
using Project.Domain.Eventos;
using Project.Domain.Fornecedores;
using Project.Domain.Tarefas;

namespace Project.Application.Negocio;

public sealed record LocalPedido(
    string? Nome,
    string? Pais,
    string? Cep,
    string? Endereco,
    string? Numero,
    string? Estado,
    string? Cidade,
    string? Bairro);

public sealed record SalvarEvento(
    string? PrimeiroNome,
    string? SegundoNome,
    DateOnly? Data,
    TimeOnly? Hora,
    decimal? OrcamentoEstimado,
    int? ConvidadosEstimados,
    LocalPedido? Cerimonia,
    LocalPedido? Recepcao,
    IReadOnlyList<string>? Tags,
    bool? SalvarNaAgenda,
    TimeOnly? TempoFesta,
    TimeOnly? InicioCerimonia,
    TimeOnly? InicioRecepcao,
    int? QuantidadePadrinhos,
    int? QuantidadeDamas,
    TipoEvento? Tipo = null,
    Guid? ClienteId = null,
    ClienteRapido? ClienteNovo = null,
    string? Local = null,
    /// <summary>Na edição: true move prazos das tarefas não concluídas; false mantém (SPEC-012 §6.6).</summary>
    bool? MoverPrazos = null,
    /// <summary>Na criação: lead contratado de onde o evento vem (card #66). Completa o que faltar com os dados dele.</summary>
    Guid? OportunidadeId = null,
    /// <summary>Na edição: nome do evento, obrigatório (SPEC-073). Não é lido na criação, que usa PrimeiroNome e SegundoNome.</summary>
    string? Nome = null,
    /// <summary>Nome livre do tipo "Outro" (SPEC-072). Na edição só vale se o evento já é "Outro"; nos outros tipos é ignorado.</summary>
    string? TipoOutro = null);

/// <summary>Cliente criado junto com o evento: só nome e WhatsApp (SPEC-008 v2).</summary>
public sealed record ClienteRapido(string? Nome, string? WhatsApp);

public sealed record ParcelaLeitura(int Numero, DateOnly Vencimento, decimal Valor, bool Entrada, SituacaoParcela Situacao);

public sealed record SubitemLeitura(Guid Id, string Descricao, int Quantidade, decimal ValorUnitario, decimal Total);

public sealed record FornecedorNoServicoLeitura(
    Guid Id,
    Guid FornecedorId,
    string Fornecedor,
    EtapaNegociacao Etapa,
    decimal? ValorOrcamento,
    string? Observacoes,
    ComprovantePagamentoLeitura? ContratoAssinado = null,
    string? ContratoAssinadoPor = null,
    DateOnly? ContratoAssinadoEm = null,
    bool TemPagamento = false);

public sealed record ServicoLeitura(
    Guid Id,
    string Nome,
    bool Contratado,
    decimal? ValorEstimado,
    decimal? ValorContratado,
    bool OcultoParaClient,
    int Ordem,
    Guid? ServicoContaId,
    IReadOnlyList<ParcelaLeitura> Parcelas,
    IReadOnlyList<SubitemLeitura> Subitens,
    IReadOnlyList<FornecedorNoServicoLeitura> Fornecedores);

public sealed record LocalLeitura(
    string? Nome,
    string? Pais,
    string? Cep,
    string? Endereco,
    string? Numero,
    string? Estado,
    string? Cidade,
    string? Bairro);

public sealed record EventoDetalhe(
    Guid Id,
    string Nome,
    string? PrimeiroNome,
    string? SegundoNome,
    TipoEvento Tipo,
    SituacaoEvento Situacao,
    DateOnly? Data,
    TimeOnly? Hora,
    int? DiasRestantes,
    decimal? OrcamentoEstimado,
    int? ConvidadosEstimados,
    TimeOnly? TempoFesta,
    TimeOnly? InicioCerimonia,
    TimeOnly? InicioRecepcao,
    int? QuantidadePadrinhos,
    int? QuantidadeDamas,
    string? UrlSite,
    bool SalvarNaAgenda,
    string? VinculoGoogle,
    Guid? ImagemId,
    LocalLeitura Cerimonia,
    LocalLeitura Recepcao,
    IReadOnlyList<string> Tags,
    IReadOnlyList<ServicoLeitura> Servicos,
    int TarefasConcluidas,
    int Tarefas,
    int ConvidadosConfirmados,
    int ConvidadosPendentes,
    int ConvidadosRecusados,
    int Convidados,
    string? TipoOutro = null);

public sealed record EventoResumo(
    Guid Id,
    string Nome,
    SituacaoEvento Situacao,
    TipoEvento Tipo,
    DateOnly? Data,
    int? DiasRestantes,
    IReadOnlyList<string> Tags,
    int TarefasConcluidas,
    int Tarefas,
    int ConvidadosConfirmados,
    int Convidados,
    bool ContratoPendente,
    string? TipoOutro = null,
    int ConvidadosSemResposta = 0);

public sealed class EventoServico(IDados dados, IConsultaCep cep, IEnvioEmail email)
{
    public async Task<IReadOnlyList<EventoResumo>> ListarAsync(
        Guid contaId,
        FiltroEventos filtro,
        DateOnly hoje,
        CancellationToken ct)
    {
        var linhas = await dados.ListarEventosAsync(contaId, filtro, ct);
        return linhas.Select(linha => new EventoResumo(
            linha.Id,
            linha.Nome,
            linha.Situacao,
            linha.Tipo,
            linha.Data,
            Dias(linha.Data, hoje),
            linha.Tags,
            linha.TarefasConcluidas,
            linha.Tarefas,
            linha.ConvidadosConfirmados,
            linha.Convidados,
            linha.ContratoPendente,
            linha.TipoOutro,
            linha.ConvidadosSemResposta)).ToArray();
    }

    public async Task<Resultado<EventoDetalhe>> ObterAsync(Guid contaId, Guid id, DateOnly hoje, CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        return Resultado<EventoDetalhe>.Sucesso(await DetalheAsync(contaId, evento, hoje, ct));
    }

    public async Task<Resultado<EventoDetalhe>> CriarAsync(Guid contaId, SalvarEvento pedido, DateOnly hoje, CancellationToken ct)
    {
        var tipo = pedido.Tipo;
        if (tipo is not TipoEvento tipoEvento || !Enum.IsDefined(tipoEvento))
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "Escolha o tipo do evento.");
        }

        var nome = NomeDoEvento.Montar(tipoEvento, pedido.PrimeiroNome, pedido.SegundoNome);
        if (nome is null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "Informe o nome.");
        }

        if (NomeDoEvento.ErroDosNomesDoCasal(pedido.PrimeiroNome, pedido.SegundoNome) is { } erroNomes)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, erroNomes);
        }

        if (nome.Length > NomeDoEvento.NomeMaximo)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "O nome do evento pode ter até 200 caracteres.");
        }

        var numeros = ValidarNumeros(pedido);
        if (numeros is not null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, numeros);
        }

        var cerimonia = await LocalAsync(pedido.Cerimonia, ct);
        if (!cerimonia.Ok)
        {
            return Resultado<EventoDetalhe>.Erro(cerimonia.Falha!.Codigo, cerimonia.Falha.Mensagem);
        }

        var recepcao = await LocalAsync(pedido.Recepcao, ct);
        if (!recepcao.Ok)
        {
            return Resultado<EventoDetalhe>.Erro(recepcao.Falha!.Codigo, recepcao.Falha.Mensagem);
        }

        Cliente? clienteExistente = null;
        Cliente? clienteNovo = null;
        if (pedido.ClienteId is Guid clienteId)
        {
            clienteExistente = await dados.ObterClienteAsync(contaId, clienteId, ct);
            if (clienteExistente is null)
            {
                return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "Escolha um cliente da conta.");
            }
        }
        else if (pedido.ClienteNovo is not null)
        {
            var montado = MontarClienteRapido(contaId, pedido.ClienteNovo);
            if (!montado.Ok)
            {
                return Resultado<EventoDetalhe>.Erro(montado.Falha!.Codigo, montado.Falha.Mensagem);
            }

            clienteNovo = montado.Valor;
        }

        // O local da criação curta vai para o nome do local da recepção (SPEC-008 v2, 8.1).
        var local = Domain.Comum.Texto.Limpo(pedido.Local);
        if (local is not null && recepcao.Valor!.Nome is null)
        {
            recepcao.Valor.Nome = local;
        }

        Domain.Funil.Oportunidade? oportunidade = null;
        if (pedido.OportunidadeId is Guid oportunidadeId)
        {
            oportunidade = await dados.ObterOportunidadeAsync(contaId, oportunidadeId, ct);
            if (oportunidade is null)
            {
                return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "Oportunidade não encontrada.");
            }

            if (oportunidade.EstagioFunil?.Tipo != Domain.Funil.TipoEstagioFunil.Contratado)
            {
                return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "Só um lead contratado pode virar evento.");
            }

            if (oportunidade.EventoId is not null)
            {
                return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "Esta oportunidade já virou evento.");
            }
        }

        // "Outro": o nome livre é obrigatório. Lead contratado "Outro" sem o campo no pedido traz o dele (card #66).
        var nomeLivre = pedido.TipoOutro;
        if (tipoEvento == TipoEvento.Outro && Domain.Comum.Texto.Limpo(nomeLivre) is null && oportunidade?.TipoEvento == TipoEvento.Outro)
        {
            nomeLivre = oportunidade.TipoEventoOutro;
        }

        var (tipoOutro, erroTipoOutro) = TipoEventoTexto.Ler(tipoEvento, nomeLivre);
        if (erroTipoOutro is not null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, erroTipoOutro);
        }

        var evento = new Evento
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            Nome = nome,
            PrimeiroNome = Domain.Comum.Texto.Limpo(pedido.PrimeiroNome),
            SegundoNome = Domain.Comum.Texto.Limpo(pedido.SegundoNome),
            Tipo = tipoEvento,
            TipoOutro = tipoOutro,
            Situacao = SituacaoEvento.EmAndamento,
            CriadoEm = Relogio.Agora,
            Data = pedido.Data,
            Hora = pedido.Hora,
            OrcamentoEstimado = pedido.OrcamentoEstimado,
            ConvidadosEstimados = pedido.ConvidadosEstimados,
            Cerimonia = cerimonia.Valor!,
            Recepcao = recepcao.Valor!,
            // Evento com data entra na agenda (SPEC-008 v2, 8.1); a edição pode tirar.
            SalvarNaAgenda = pedido.SalvarNaAgenda ?? pedido.Data is not null,
            TempoFesta = pedido.TempoFesta,
            InicioCerimonia = pedido.InicioCerimonia,
            InicioRecepcao = pedido.InicioRecepcao,
            QuantidadePadrinhos = pedido.QuantidadePadrinhos,
            QuantidadeDamas = pedido.QuantidadeDamas,
        };

        if (oportunidade is not null)
        {
            EventoDaOportunidade.Completar(evento, oportunidade);
            oportunidade.EventoId = evento.Id;
            if (pedido.SalvarNaAgenda is null)
            {
                evento.SalvarNaAgenda = evento.Data is not null;
            }
        }

        var agenda = evento.SalvarNaAgenda && evento.Data is not null
            ? new CompromissoAgenda
            {
                Id = Guid.NewGuid(),
                ContaId = contaId,
                EventoId = evento.Id,
                Descricao = evento.Nome,
                Data = evento.Data,
                Hora = evento.Hora,
            }
            : null;

        var cliente = clienteExistente ?? clienteNovo;
        if (cliente is not null)
        {
            cliente.Vinculos.Add(new VinculoCliente { ClienteId = cliente.Id, EventoId = evento.Id });
        }

        await dados.InserirEventoAsync(evento, [], agenda, clienteNovo, ct);
        await dados.SubstituirTagsAsync(evento, LimparTags(pedido.Tags), ct);
        return Resultado<EventoDetalhe>.Sucesso(await DetalheAsync(contaId, evento, hoje, ct));
    }

    public async Task<Resultado<EventoDetalhe>> AtualizarAsync(
        Guid contaId,
        Guid id,
        SalvarEvento pedido,
        DateOnly hoje,
        CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (evento.Situacao != SituacaoEvento.EmAndamento)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        // O nome do evento é obrigatório na edição (SPEC-073, decisão do dono de 29/11): Nome 1 e Nome 2 não o mudam.
        if (NomeDoEvento.ErroDoNome(pedido.Nome) is { } erroNome)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, erroNome);
        }

        if (NomeDoEvento.ErroDosNomesDoCasal(pedido.PrimeiroNome, pedido.SegundoNome) is { } erroNomes)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, erroNomes);
        }

        var nome = Domain.Comum.Texto.Limpo(pedido.Nome)!;

        // Só o nome livre do "Outro" muda na edição; o tipo continua o mesmo (SPEC-072 §3). Nos outros tipos o que vier é ignorado.
        var (tipoOutro, erroTipoOutro) = TipoEventoTexto.Ler(evento.Tipo, pedido.TipoOutro);
        if (erroTipoOutro is not null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, erroTipoOutro);
        }

        var numeros = ValidarNumeros(pedido);
        if (numeros is not null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, numeros);
        }

        var cerimonia = await LocalAsync(pedido.Cerimonia, ct);
        if (!cerimonia.Ok)
        {
            return Resultado<EventoDetalhe>.Erro(cerimonia.Falha!.Codigo, cerimonia.Falha.Mensagem);
        }

        var recepcao = await LocalAsync(pedido.Recepcao, ct);
        if (!recepcao.Ok)
        {
            return Resultado<EventoDetalhe>.Erro(recepcao.Falha!.Codigo, recepcao.Falha.Mensagem);
        }

        var dataAnterior = evento.Data;
        if (dataAnterior is DateOnly antiga
            && pedido.Data is DateOnly nova
            && antiga != nova
            && pedido.MoverPrazos == true)
        {
            var delta = nova.DayNumber - antiga.DayNumber;
            var tarefas = await dados.ListarTarefasAsync(contaId, id, ct);
            foreach (var tarefa in tarefas)
            {
                // Tarefa relativa acompanha a data sozinha (SPEC-012 v3 §6.7); "Mover" só trata data exata.
                if (tarefa.Situacao == SituacaoTarefa.Concluida || tarefa.Prazo is null || tarefa.PrazoRelativo is not null)
                {
                    continue;
                }

                var obtida = await dados.ObterTarefaAsync(contaId, tarefa.Id, ct);
                if (obtida?.Prazo is DateOnly prazo)
                {
                    obtida.Prazo = prazo.AddDays(delta);
                }
            }

            await dados.SalvarTarefaAsync(ct);
            await dados.MoverPrazosDosItensAsync(contaId, id, delta, ct);
        }

        evento.Nome = nome;
        evento.TipoOutro = tipoOutro;
        if (evento.Tipo != TipoEvento.Casamento)
        {
            // Outros tipos têm um nome só: PrimeiroNome acompanha o nome do evento (SPEC-073 §5.3.1).
            evento.PrimeiroNome = nome;
            evento.SegundoNome = null;
        }
        else
        {
            evento.PrimeiroNome = Domain.Comum.Texto.Limpo(pedido.PrimeiroNome);
            evento.SegundoNome = Domain.Comum.Texto.Limpo(pedido.SegundoNome);
        }

        evento.Data = pedido.Data;
        evento.Hora = pedido.Hora;
        evento.OrcamentoEstimado = pedido.OrcamentoEstimado;
        evento.ConvidadosEstimados = pedido.ConvidadosEstimados;
        evento.Cerimonia ??= new LocalEvento();
        evento.Recepcao ??= new LocalEvento();
        CopiarLocal(evento.Cerimonia, cerimonia.Valor!);
        CopiarLocal(evento.Recepcao, recepcao.Valor!);
        evento.SalvarNaAgenda = pedido.SalvarNaAgenda ?? evento.SalvarNaAgenda;
        evento.TempoFesta = pedido.TempoFesta;
        evento.InicioCerimonia = pedido.InicioCerimonia;
        evento.InicioRecepcao = pedido.InicioRecepcao;
        evento.QuantidadePadrinhos = pedido.QuantidadePadrinhos;
        evento.QuantidadeDamas = pedido.QuantidadeDamas;
        await dados.SubstituirTagsAsync(evento, LimparTags(pedido.Tags), ct);
        await dados.SincronizarAgendaAsync(evento, ct);
        await dados.SalvarEventoAsync(ct);
        if (dataAnterior != evento.Data)
        {
            await dados.RecalcularPrazosRelativosAsync(contaId, id, evento.Data, ct);
        }

        return Resultado<EventoDetalhe>.Sucesso(await DetalheAsync(contaId, evento, hoje, ct));
    }

    /// <summary>
    /// Antes de salvar a edição (card #83): o que mudou em data, horário e local, quem receberia o aviso
    /// e o texto do e-mail. Não grava nem envia nada.
    /// </summary>
    public async Task<Resultado<PreviaAvisoMudanca>> PreviaAvisoAsync(Guid contaId, Guid id, SalvarEvento pedido, CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<PreviaAvisoMudanca>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var cerimonia = await LocalAsync(pedido.Cerimonia, ct);
        if (!cerimonia.Ok)
        {
            return Resultado<PreviaAvisoMudanca>.Erro(cerimonia.Falha!.Codigo, cerimonia.Falha.Mensagem);
        }

        var recepcao = await LocalAsync(pedido.Recepcao, ct);
        if (!recepcao.Ok)
        {
            return Resultado<PreviaAvisoMudanca>.Erro(recepcao.Falha!.Codigo, recepcao.Falha.Mensagem);
        }

        var mudancas = AvisoMudancaEvento.Comparar(evento, pedido.Data, pedido.Hora, cerimonia.Valor!, recepcao.Valor!);
        var destinatarios = AvisoMudancaEvento.Destinatarios(await dados.ClientesDoEventoAsync(contaId, id, ct));
        var perfil = await dados.ObterPerfilAsync(contaId, ct);
        // O nome da prévia é o que a edição vai gravar (mesmo tratamento do SalvarAsync), sem tocar na entidade rastreada.
        var nomeNovo = Domain.Comum.Texto.Limpo(pedido.Nome) ?? evento.Nome;
        var conteudo = AvisoMudancaEvento.Montar(nomeNovo, perfil?.NomeEmpresa, mudancas, null);
        return Resultado<PreviaAvisoMudanca>.Sucesso(new PreviaAvisoMudanca(
            mudancas,
            destinatarios,
            conteudo.Assunto,
            conteudo.Titulo,
            conteudo.Paragrafos,
            conteudo.Nota));
    }

    /// <summary>Envia o aviso confirmado na tela para os clientes do evento com e-mail (card #83).</summary>
    public async Task<Resultado<AvisoMudancaEnviado>> EnviarAvisoAsync(Guid contaId, Guid id, EnviarAvisoMudanca pedido, CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<AvisoMudancaEnviado>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (AvisoMudancaEvento.Validar(pedido) is { } erro)
        {
            return Resultado<AvisoMudancaEnviado>.Erro(Codigos.Validacao, erro);
        }

        var destinatarios = AvisoMudancaEvento.Destinatarios(await dados.ClientesDoEventoAsync(contaId, id, ct));
        if (destinatarios.Count == 0)
        {
            return Resultado<AvisoMudancaEnviado>.Erro(Codigos.Validacao, "Nenhum cliente do evento tem e-mail cadastrado.");
        }

        var perfil = await dados.ObterPerfilAsync(contaId, ct);
        var conteudo = AvisoMudancaEvento.Montar(evento, perfil?.NomeEmpresa, pedido.Mudancas!, pedido.Recado);
        // Um destinatário recusado pelo SMTP não interrompe os outros. Nada é registrado aqui: a exceção pode trazer o
        // e-mail do cliente na mensagem, e o envio já deixa no log o modelo e o tipo do erro.
        var enviados = 0;
        var falhas = 0;
        foreach (var destino in destinatarios)
        {
            try
            {
                await email.EnviarAsync(destino.Email, conteudo, ct);
                enviados++;
            }
            catch (Exception falhaDeEnvio) when (falhaDeEnvio is not OperationCanceledException)
            {
                falhas++;
            }
        }

        return enviados == 0
            ? Resultado<AvisoMudancaEnviado>.Erro(Codigos.Validacao, "Não foi possível enviar o aviso.")
            : Resultado<AvisoMudancaEnviado>.Sucesso(new AvisoMudancaEnviado(enviados, falhas));
    }

    public async Task<Resultado<EventoDetalhe>> EncerrarAsync(
        Guid contaId,
        Guid id,
        SituacaoEvento destino,
        DateOnly hoje,
        CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        if (evento.Situacao != SituacaoEvento.EmAndamento || destino == SituacaoEvento.EmAndamento)
        {
            return Resultado<EventoDetalhe>.Erro(Codigos.Validacao, "O evento não está em andamento.");
        }

        evento.Situacao = destino;
        await dados.SalvarEventoAsync(ct);
        return Resultado<EventoDetalhe>.Sucesso(await DetalheAsync(contaId, evento, hoje, ct));
    }

    public async Task<Resultado<Guid?>> GuardarImagemAsync(Guid contaId, Guid id, Guid imagemId, CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<Guid?>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var anterior = evento.ImagemId;
        evento.ImagemId = imagemId;
        await dados.SalvarEventoAsync(ct);
        return Resultado<Guid?>.Sucesso(anterior);
    }

    public async Task<Resultado<Guid?>> RemoverImagemAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<Guid?>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var anterior = evento.ImagemId;
        evento.ImagemId = null;
        await dados.SalvarEventoAsync(ct);
        return Resultado<Guid?>.Sucesso(anterior);
    }

    private async Task<Resultado<LocalEvento>> LocalAsync(LocalPedido? pedido, CancellationToken ct)
    {
        var local = new LocalEvento
        {
            Nome = Domain.Comum.Texto.Limpo(pedido?.Nome),
            Pais = Domain.Comum.Texto.Limpo(pedido?.Pais),
            Numero = Domain.Comum.Texto.Limpo(pedido?.Numero),
            Endereco = Domain.Comum.Texto.Limpo(pedido?.Endereco),
            Estado = Domain.Comum.Texto.Limpo(pedido?.Estado),
            Cidade = Domain.Comum.Texto.Limpo(pedido?.Cidade),
            Bairro = Domain.Comum.Texto.Limpo(pedido?.Bairro),
        };
        if (Domain.Comum.Texto.Vazio(pedido?.Cep))
        {
            return Resultado<LocalEvento>.Sucesso(local);
        }

        var cepMascarado = Mascaras.Cep(pedido!.Cep);
        if (string.IsNullOrEmpty(cepMascarado))
        {
            return Resultado<LocalEvento>.Erro(Codigos.Validacao, "O CEP deve ter 8 dígitos.");
        }

        local.Cep = cepMascarado;
        var encontrado = await cep.ConsultarAsync(Mascaras.SoDigitos(cepMascarado)!, ct);
        if (encontrado is not null)
        {
            local.Pais = encontrado.Pais;
            local.Endereco = encontrado.Endereco;
            local.Estado = encontrado.Estado;
            local.Cidade = encontrado.Cidade;
            local.Bairro = encontrado.Bairro;
        }

        return Resultado<LocalEvento>.Sucesso(local);
    }

    /// <summary>Resumo do evento em cartões e alertas (SPEC-008 v2, 6.2).</summary>
    public async Task<Resultado<ResumoEvento>> ResumoAsync(Guid contaId, Guid id, DateOnly hoje, CancellationToken ct)
    {
        var evento = await dados.ObterEventoAsync(contaId, id, ct);
        if (evento is null)
        {
            return Resultado<ResumoEvento>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var tarefas = await dados.ListarTarefasAsync(contaId, evento.Id, ct);
        var convites = await dados.ListarConvitesAsync(contaId, evento.Id, ct);
        var clientesDoEvento = await dados.ClientesDoEventoAsync(contaId, evento.Id, ct);
        return Resultado<ResumoEvento>.Sucesso(ResumoDoEvento.Calcular(
            evento,
            tarefas,
            convites.SelectMany(convite => convite.Convidados).Select(convidado => convidado.Situacao).ToArray(),
            clientesDoEvento.FirstOrDefault(),
            hoje,
            await dados.OportunidadeComContratoPendenteAsync(contaId, evento.Id, ct)));
    }

    /// <summary>Valida e monta o cliente da criação curta: nome e WhatsApp com DDD.</summary>
    public static Resultado<Cliente> MontarClienteRapido(Guid contaId, ClienteRapido pedido)
    {
        var nome = Domain.Comum.Texto.Limpo(pedido.Nome);
        if (nome is null)
        {
            return Resultado<Cliente>.Erro(Codigos.Validacao, "Informe o nome do cliente.");
        }

        var whatsapp = Mascaras.Celular(pedido.WhatsApp);
        if (string.IsNullOrEmpty(whatsapp))
        {
            return Resultado<Cliente>.Erro(Codigos.Validacao, "Informe o WhatsApp com DDD.");
        }

        return Resultado<Cliente>.Sucesso(new Cliente
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            Nome = nome,
            Papel = null,
            Ddi = "+55",
            Celular = whatsapp,
        });
    }

    private Task<EventoDetalhe> DetalheAsync(Guid contaId, Evento evento, DateOnly hoje, CancellationToken ct) =>
        EventoMapeamento.DetalheAsync(dados, contaId, evento, hoje, ct);

    private static void CopiarLocal(LocalEvento destino, LocalEvento origem)
    {
        destino.Nome = origem.Nome;
        destino.Pais = origem.Pais;
        destino.Cep = origem.Cep;
        destino.Endereco = origem.Endereco;
        destino.Numero = origem.Numero;
        destino.Estado = origem.Estado;
        destino.Cidade = origem.Cidade;
        destino.Bairro = origem.Bairro;
    }

    private static LocalLeitura LerLocal(LocalEvento local) => EventoMapeamento.LerLocal(local);

    private static int? Dias(DateOnly? data, DateOnly hoje) => EventoMapeamento.Dias(data, hoje);

    private static string? ValidarNumeros(SalvarEvento pedido)
    {
        if (pedido.OrcamentoEstimado is < 0 || pedido.ConvidadosEstimados is < 0
            || pedido.QuantidadePadrinhos is < 0 || pedido.QuantidadeDamas is < 0)
        {
            return "Use um número maior ou igual a zero.";
        }

        return null;
    }

    private static List<string> LimparTags(IReadOnlyList<string>? tags) =>
        (tags ?? []).Select(Domain.Comum.Texto.Limpo).OfType<string>()
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
}
