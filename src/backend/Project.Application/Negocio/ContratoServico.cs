using Project.Application.Arquivos;
using Project.Application.Comum;
using Project.Domain.Contratos;

namespace Project.Application.Negocio;

/// <param name="Formato">"texto" (padrão) ou "word". No Word, <paramref name="WordArquivoId"/> é o .docx já enviado.</param>
public sealed record SalvarContrato(string? Nome, string? Texto, string? Formato = null, Guid? WordArquivoId = null);

public sealed record ContratoLeitura(
    Guid Id,
    string Nome,
    string Texto,
    DateTimeOffset AtualizadoEm,
    Guid? LogoArquivoId = null,
    Guid? FundoArquivoId = null,
    string Formato = FormatoModelo.Texto,
    Guid? WordArquivoId = null,
    string? WordNome = null);

public sealed record ContratoResumo(Guid Id, string Nome, DateTimeOffset AtualizadoEm, string Formato = FormatoModelo.Texto);

/// <summary>Live Preview do modelo Word: o .docx com exemplos (base64), as tags achadas e as que não existem.</summary>
public sealed record PreviaWord(string Documento, IReadOnlyList<string> Tags, IReadOnlyList<string> Desconhecidas);

public sealed record CamposContratoLeitura(IReadOnlyList<CampoMesclagem> Campos);

public interface IDadosContrato
{
    Task<IReadOnlyList<ContratoConta>> ListarAsync(Guid contaId, CancellationToken ct);

    Task<ContratoConta?> ObterAsync(Guid contaId, Guid id, CancellationToken ct);

    Task InserirAsync(ContratoConta contrato, CancellationToken ct);

    Task RemoverAsync(ContratoConta contrato, CancellationToken ct);

    Task SalvarAsync(CancellationToken ct);
}

/// <summary>Cadastro de contratos da conta, sem vínculo com modelo de evento nem com evento (SPEC-030 v3).</summary>
public sealed class ContratoServico(IDadosContrato dados, IArmazenamentoArquivo? arquivos = null)
{
    public CamposContratoLeitura Campos() => new(Mesclagem.Campos);

    public async Task<IReadOnlyList<ContratoResumo>> ListarAsync(Guid contaId, CancellationToken ct) =>
        (await dados.ListarAsync(contaId, ct))
            .OrderBy(item => item.Nome, StringComparer.CurrentCultureIgnoreCase)
            .Select(item => new ContratoResumo(item.Id, item.Nome, item.AtualizadoEm, item.Formato))
            .ToArray();

    public async Task<Resultado<ContratoLeitura>> ObterAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var contrato = await dados.ObterAsync(contaId, id, ct);
        return contrato is null
            ? Resultado<ContratoLeitura>.Erro(Codigos.Indisponivel, "Indisponível.")
            : Resultado<ContratoLeitura>.Sucesso(Ler(contrato));
    }

    public async Task<Resultado<ContratoLeitura>> SalvarAsync(Guid contaId, Guid? id, SalvarContrato pedido, CancellationToken ct)
    {
        var nome = Domain.Comum.Texto.Limpo(pedido.Nome);
        if (nome is null || nome.Length > 120)
        {
            return Resultado<ContratoLeitura>.Erro(Codigos.Validacao, "Informe o nome do contrato (até 120 caracteres).");
        }

        var formato = string.IsNullOrWhiteSpace(pedido.Formato) ? FormatoModelo.Texto : pedido.Formato.Trim().ToLowerInvariant();
        if (formato is not (FormatoModelo.Texto or FormatoModelo.Word))
        {
            return Resultado<ContratoLeitura>.Erro(Codigos.Validacao, "Escolha como o modelo é feito: escrito na plataforma ou documento Word.");
        }

        string? texto;
        string? wordNome = null;
        if (formato == FormatoModelo.Word)
        {
            if (pedido.WordArquivoId is not Guid wordId)
            {
                return Resultado<ContratoLeitura>.Erro(Codigos.Validacao, "Envie o documento Word (.docx) do modelo.");
            }

            var lido = await LerWordAsync(contaId, wordId, ct);
            if (lido is null)
            {
                return Resultado<ContratoLeitura>.Erro(Codigos.Validacao, "O documento Word não foi encontrado. Envie o arquivo .docx de novo.");
            }

            texto = MesclagemWord.Texto(lido.Value.Bytes);
            wordNome = lido.Value.Nome;
        }
        else
        {
            texto = pedido.Texto?.Trim();
            if (HtmlSeguro.EhHtml(texto))
            {
                texto = HtmlSeguro.Sanitizar(texto, HtmlSeguro.LimiteContrato);
            }

            if (string.IsNullOrEmpty(texto) || !HtmlSeguro.TemTexto(texto))
            {
                return Resultado<ContratoLeitura>.Erro(Codigos.Validacao, "Informe o texto do contrato.");
            }
        }

        var agora = Relogio.Agora;
        ContratoConta? contrato;
        if (id is Guid existente)
        {
            contrato = await dados.ObterAsync(contaId, existente, ct);
            if (contrato is null)
            {
                return Resultado<ContratoLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
            }
        }
        else
        {
            contrato = new ContratoConta { Id = Guid.NewGuid(), ContaId = contaId, CriadoEm = agora };
            await dados.InserirAsync(contrato, ct);
        }

        contrato.Nome = nome;
        contrato.Texto = texto;
        contrato.Formato = formato;
        contrato.WordArquivoId = formato == FormatoModelo.Word ? pedido.WordArquivoId : null;
        contrato.WordNome = wordNome;
        contrato.AtualizadoEm = agora;
        await dados.SalvarAsync(ct);
        return Resultado<ContratoLeitura>.Sucesso(Ler(contrato));
    }

    public async Task<Resultado<bool>> ExcluirAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var contrato = await dados.ObterAsync(contaId, id, ct);
        if (contrato is null)
        {
            return Resultado<bool>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        await dados.RemoverAsync(contrato, ct);
        await dados.SalvarAsync(ct);
        return Resultado<bool>.Sucesso(true);
    }

    /// <summary>Liga (ou, com arquivo nulo, desliga) a logo ou o fundo (SPEC-056). Devolve o arquivo ligado antes.</summary>
    public async Task<Resultado<Guid?>> DefinirImagemAsync(Guid contaId, Guid id, bool logo, Guid? arquivoId, CancellationToken ct)
    {
        var contrato = await dados.ObterAsync(contaId, id, ct);
        if (contrato is null)
        {
            return Resultado<Guid?>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var anterior = logo ? contrato.LogoArquivoId : contrato.FundoArquivoId;
        if (logo)
        {
            contrato.LogoArquivoId = arquivoId;
        }
        else
        {
            contrato.FundoArquivoId = arquivoId;
        }

        contrato.AtualizadoEm = Relogio.Agora;
        await dados.SalvarAsync(ct);
        return Resultado<Guid?>.Sucesso(anterior);
    }

    /// <summary>Live Preview do Word: o documento com os exemplos destacados no lugar das tags.</summary>
    public async Task<Resultado<PreviaWord>> PreviaWordAsync(Guid contaId, Guid arquivoId, CancellationToken ct)
    {
        var lido = await LerWordAsync(contaId, arquivoId, ct);
        if (lido is null)
        {
            return Resultado<PreviaWord>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var bytes = lido.Value.Bytes;
        var tags = MesclagemWord.Tags(bytes);
        var conhecidas = Mesclagem.Campos.Select(campo => campo.Marca).ToHashSet();
        var preenchido = MesclagemWord.Preencher(bytes, Mesclagem.Exemplos(), destacar: true);
        return Resultado<PreviaWord>.Sucesso(new PreviaWord(
            Convert.ToBase64String(preenchido),
            tags,
            tags.Where(tag => !conhecidas.Contains(tag)).ToArray()));
    }

    private async Task<(byte[] Bytes, string Nome)?> LerWordAsync(Guid contaId, Guid arquivoId, CancellationToken ct)
    {
        if (arquivos is null)
        {
            return null;
        }

        using var aberto = await arquivos.AbrirAsync(arquivoId, contaId, ct);
        if (aberto is null)
        {
            return null;
        }

        using var memoria = new MemoryStream();
        await aberto.Conteudo.CopyToAsync(memoria, ct);
        var bytes = memoria.ToArray();
        return MesclagemWord.EhDocx(bytes) ? (bytes, aberto.NomeOriginal) : null;
    }

    /// <summary>
    /// Cópia do modelo de contrato para a conta dada (SPEC-084). Os arquivos (logo, fundo e Word) são os que quem chama
    /// já copiou para a conta de destino. O texto em HTML passa de novo pela limpeza.
    /// </summary>
    public static ContratoConta Copiar(ContratoConta origem, Guid contaId, string nome, Guid? logoArquivoId, Guid? fundoArquivoId, Guid? wordArquivoId)
    {
        var agora = Relogio.Agora;
        var word = origem.Formato == FormatoModelo.Word && wordArquivoId is not null;
        return new ContratoConta
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            Nome = nome.Length > 120 ? nome[..120] : nome,
            Texto = HtmlSeguro.EhHtml(origem.Texto) ? HtmlSeguro.Sanitizar(origem.Texto, HtmlSeguro.LimiteContrato) : origem.Texto,
            LogoArquivoId = logoArquivoId,
            FundoArquivoId = fundoArquivoId,
            Formato = word ? FormatoModelo.Word : FormatoModelo.Texto,
            WordArquivoId = word ? wordArquivoId : null,
            WordNome = word ? origem.WordNome : null,
            CriadoEm = agora,
            AtualizadoEm = agora,
        };
    }

    public static ContratoLeitura Ler(ContratoConta contrato) =>
        new(contrato.Id, contrato.Nome, contrato.Texto, contrato.AtualizadoEm, contrato.LogoArquivoId, contrato.FundoArquivoId,
            contrato.Formato, contrato.WordArquivoId, contrato.WordNome);
}
