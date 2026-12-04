using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Project.Application.Arquivos;
using Project.Application.Comum;
using Project.Infrastructure.Persistencia;

namespace Project.Infrastructure.Arquivos;

public sealed class ArmazenamentoOpcoes
{
    public string Root { get; set; } = "storage";

    public long MaxImageBytes { get; set; } = 5 * 1024 * 1024;
}

public sealed class ArmazenamentoArquivo(
    AppDbContext banco,
    IOptions<ArmazenamentoOpcoes> opcoes,
    ILogger<ArmazenamentoArquivo> logs) : IArmazenamentoArquivo
{
    private const string Mensagem = "A imagem não foi aceita. Use JPG, PNG ou WebP de até 5 MB.";
    private const string MensagemWord = "O arquivo não foi aceito. Envie um documento Word (.docx) de até 10 MB.";
    private const long MaxWordBytes = 10 * 1024 * 1024;
    private const string MensagemDocumento = "O arquivo não foi aceito. Use JPG, JPEG, PNG ou PDF de até 5 MB.";

    public Task<Resultado<ArquivoGuardado>> GuardarImagemAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        CancellationToken ct) =>
        GuardarAsync(conteudo, nomeOriginal, contaId, documento: false, ct);

    public Task<Resultado<ArquivoGuardado>> GuardarDocumentoAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        CancellationToken ct) =>
        GuardarAsync(conteudo, nomeOriginal, contaId, documento: true, ct);

    public Task<Resultado<ArquivoGuardado>> GuardarWordAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        CancellationToken ct) =>
        GuardarAsync(conteudo, nomeOriginal, contaId, documento: true, ct, word: true);

    private async Task<Resultado<ArquivoGuardado>> GuardarAsync(
        Stream conteudo,
        string? nomeOriginal,
        Guid contaId,
        bool documento,
        CancellationToken ct,
        bool word = false)
    {
        var mensagem = word ? MensagemWord : documento ? MensagemDocumento : Mensagem;
        var limite = word ? MaxWordBytes : opcoes.Value.MaxImageBytes;
        var raiz = Raiz();
        var tempDir = Path.Combine(raiz, "temp");
        Directory.CreateDirectory(tempDir);
        var temp = Path.Combine(tempDir, Guid.NewGuid().ToString("N"));
        string? final = null;
        try
        {
            long total = 0;
            await using (var destino = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true))
            {
                var buffer = new byte[81920];
                int lidos;
                while ((lidos = await conteudo.ReadAsync(buffer, ct)) > 0)
                {
                    total += lidos;
                    if (total > limite)
                    {
                        return Resultado<ArquivoGuardado>.Erro(Codigos.Validacao, mensagem);
                    }

                    await destino.WriteAsync(buffer.AsMemory(0, lidos), ct);
                }
            }

            if (total == 0)
            {
                return Resultado<ArquivoGuardado>.Erro(Codigos.Validacao, mensagem);
            }

            var tipo = word ? DetectarWord(temp) : Detectar(temp);
            var aceito = tipo is not null && (word ? tipo.Value.Extensao is ".docx" : documento ? tipo.Value.Extensao is ".jpg" or ".png" or ".pdf" : tipo.Value.Extensao is not ".pdf");
            if (!aceito || !ExtensaoConfere(nomeOriginal, tipo!.Value.Extensao))
            {
                return Resultado<ArquivoGuardado>.Erro(Codigos.Validacao, mensagem);
            }

            if (documento && !word && tipo.Value.Extensao is ".jpg" or ".png"
                && ReducaoImagem.Reduzir(temp, tipo.Value.Extensao == ".jpg") is byte[] reduzida)
            {
                await File.WriteAllBytesAsync(temp, reduzida, ct);
                total = reduzida.Length;
            }

            var agora = Relogio.AgoraUtc;
            var nomeFisico = $"{Guid.NewGuid():N}{tipo.Value.Extensao}";
            var relativo = Path.Combine(word ? "word" : documento ? "documentos" : "images", agora.Year.ToString("0000"), agora.Month.ToString("00"), nomeFisico);
            final = Path.GetFullPath(Path.Combine(raiz, relativo));
            if (!final.StartsWith(raiz, StringComparison.OrdinalIgnoreCase))
            {
                return Resultado<ArquivoGuardado>.Erro(Codigos.Validacao, mensagem);
            }

            Directory.CreateDirectory(Path.GetDirectoryName(final)!);
            File.Move(temp, final, overwrite: false);
            temp = "";

            var registro = new ArquivoRegistro
            {
                Id = Guid.NewGuid(),
                ContaId = contaId,
                NomeOriginal = Sanitizar(nomeOriginal, tipo.Value.Extensao),
                TipoConteudo = tipo.Value.Mime,
                Tamanho = total,
                CaminhoRelativo = relativo.Replace('\\', '/'),
            };
            try
            {
                banco.Arquivos.Add(registro);
                await banco.SaveChangesAsync(ct);
            }
            catch (Exception ex)
            {
                logs.LogError(ex, "Falha ao gravar o metadado da imagem {ArquivoId}.", registro.Id);
                ApagarSilencioso(final);
                throw;
            }

            return Resultado<ArquivoGuardado>.Sucesso(new ArquivoGuardado(registro.Id, registro.NomeOriginal, registro.TipoConteudo));
        }
        finally
        {
            if (!string.IsNullOrEmpty(temp))
            {
                ApagarSilencioso(temp);
            }
        }
    }

    public async Task<ArquivoAberto?> AbrirAsync(Guid id, Guid contaId, CancellationToken ct)
    {
        var registro = await banco.Arquivos.AsNoTracking().FirstOrDefaultAsync(arquivo => arquivo.Id == id && arquivo.ContaId == contaId, ct);
        return Abrir(registro);
    }

    public async Task<ArquivoAberto?> AbrirDeOutraContaAsync(Guid id, Guid contaId, CancellationToken ct)
    {
        var registro = await banco.Arquivos.AsNoTracking().IgnoreQueryFilters().FirstOrDefaultAsync(arquivo => arquivo.Id == id && arquivo.ContaId == contaId, ct);
        return Abrir(registro);
    }

    private ArquivoAberto? Abrir(ArquivoRegistro? registro)
    {
        if (registro is null || CaminhoFisico(registro) is not string completo || !File.Exists(completo))
        {
            return null;
        }

        var fluxo = new FileStream(completo, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);
        return new ArquivoAberto(registro.NomeOriginal, registro.TipoConteudo, fluxo);
    }

    /// <summary>Caminho no disco, ou nulo se o registro aponta para fora da raiz do armazenamento.</summary>
    private string? CaminhoFisico(ArquivoRegistro registro)
    {
        if (registro.CaminhoRelativo.Contains("..", StringComparison.Ordinal))
        {
            return null;
        }

        var raiz = Raiz();
        var completo = Path.GetFullPath(Path.Combine(raiz, registro.CaminhoRelativo.Replace('/', Path.DirectorySeparatorChar)));
        return completo.StartsWith(raiz, StringComparison.OrdinalIgnoreCase) ? completo : null;
    }

    public async Task<ArquivoGuardado?> CopiarParaContaAsync(Guid id, Guid contaOrigem, Guid contaDestino, CancellationToken ct)
    {
        var origem = await banco.Arquivos.AsNoTracking().IgnoreQueryFilters()
            .FirstOrDefaultAsync(arquivo => arquivo.Id == id && arquivo.ContaId == contaOrigem, ct);
        if (origem is null || CaminhoFisico(origem) is not string caminhoOrigem || !File.Exists(caminhoOrigem))
        {
            return null;
        }

        // Mesma pasta e mesma extensão do original, com outro nome físico: cada conta tem o próprio arquivo.
        var pasta = Path.GetDirectoryName(origem.CaminhoRelativo.Replace('/', Path.DirectorySeparatorChar)) ?? "";
        var relativo = Path.Combine(pasta, $"{Guid.NewGuid():N}{Path.GetExtension(caminhoOrigem)}");
        var destino = Path.GetFullPath(Path.Combine(Raiz(), relativo));
        await using (var leitura = new FileStream(caminhoOrigem, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true))
        await using (var escrita = new FileStream(destino, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true))
        {
            await leitura.CopyToAsync(escrita, ct);
        }

        var registro = new ArquivoRegistro
        {
            Id = Guid.NewGuid(),
            ContaId = contaDestino,
            NomeOriginal = origem.NomeOriginal,
            TipoConteudo = origem.TipoConteudo,
            Tamanho = origem.Tamanho,
            CaminhoRelativo = relativo.Replace('\\', '/'),
        };
        banco.Arquivos.Add(registro);
        return new ArquivoGuardado(registro.Id, registro.NomeOriginal, registro.TipoConteudo);
    }

    public void DesfazerCopia(Guid id)
    {
        var entrada = banco.ChangeTracker.Entries<ArquivoRegistro>().FirstOrDefault(item => item.Entity.Id == id);
        if (entrada is null || entrada.State != EntityState.Added)
        {
            return;
        }

        if (CaminhoFisico(entrada.Entity) is string completo)
        {
            ApagarSilencioso(completo);
        }

        entrada.State = EntityState.Detached;
    }

    public async Task DescartarAsync(Guid id, CancellationToken ct)
    {
        var registro = await banco.Arquivos.FirstOrDefaultAsync(arquivo => arquivo.Id == id, ct);
        if (registro is null)
        {
            return;
        }

        var raiz = Raiz();
        var completo = Path.GetFullPath(Path.Combine(raiz, registro.CaminhoRelativo.Replace('/', Path.DirectorySeparatorChar)));
        banco.Arquivos.Remove(registro);
        try
        {
            await banco.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Outro registro ainda usa o arquivo (FK RESTRICT, ex.: logo copiado do modelo para o contrato):
            // fica guardado e só sai quando ninguém mais usar (SPEC-062 Fase 3).
            banco.Entry(registro).State = EntityState.Unchanged;
            return;
        }

        if (completo.StartsWith(raiz, StringComparison.OrdinalIgnoreCase))
        {
            ApagarSilencioso(completo);
        }
    }

    private string Raiz()
    {
        var cheia = Path.GetFullPath(opcoes.Value.Root);
        return cheia.EndsWith(Path.DirectorySeparatorChar) ? cheia : cheia + Path.DirectorySeparatorChar;
    }

    private static (string Extensao, string Mime)? Detectar(string caminho)
    {
        Span<byte> cabecalho = stackalloc byte[16];
        using var leitura = File.OpenRead(caminho);
        var lidos = leitura.Read(cabecalho);
        if (lidos >= 3 && cabecalho[0] == 0xFF && cabecalho[1] == 0xD8 && cabecalho[2] == 0xFF)
        {
            return (".jpg", "image/jpeg");
        }

        if (lidos >= 8 && cabecalho[0] == 0x89 && cabecalho[1] == 0x50 && cabecalho[2] == 0x4E && cabecalho[3] == 0x47)
        {
            return (".png", "image/png");
        }

        if (lidos >= 5 && cabecalho[0] == (byte)'%' && cabecalho[1] == (byte)'P' && cabecalho[2] == (byte)'D' && cabecalho[3] == (byte)'F' && cabecalho[4] == (byte)'-')
        {
            return (".pdf", "application/pdf");
        }

        if (lidos >= 12
            && cabecalho[0] == (byte)'R' && cabecalho[1] == (byte)'I' && cabecalho[2] == (byte)'F' && cabecalho[3] == (byte)'F'
            && cabecalho[8] == (byte)'W' && cabecalho[9] == (byte)'E' && cabecalho[10] == (byte)'B' && cabecalho[11] == (byte)'P')
        {
            return (".webp", "image/webp");
        }

        return null;
    }

    /// <summary>.docx: zip com word/document.xml legível.</summary>
    private static (string Extensao, string Mime)? DetectarWord(string caminho) =>
        Project.Domain.Contratos.MesclagemWord.EhDocx(File.ReadAllBytes(caminho))
            ? (".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
            : null;

    private static bool ExtensaoConfere(string? nomeOriginal, string extensaoDetectada)
    {
        var extensao = Path.GetExtension(Sanitizar(nomeOriginal, extensaoDetectada)).ToLowerInvariant();
        if (extensao is ".jpeg")
        {
            extensao = ".jpg";
        }

        return extensao == extensaoDetectada;
    }

    private static string Sanitizar(string? nomeOriginal, string extensao)
    {
        var nome = Path.GetFileName(nomeOriginal ?? "");
        var limpo = new string(nome.Where(caractere => !char.IsControl(caractere)).ToArray()).Replace("..", "", StringComparison.Ordinal);
        return string.IsNullOrWhiteSpace(limpo) ? $"imagem{extensao}" : limpo;
    }

    private static void ApagarSilencioso(string caminho)
    {
        try
        {
            if (File.Exists(caminho))
            {
                File.Delete(caminho);
            }
        }
        catch (IOException)
        {
        }
    }
}
