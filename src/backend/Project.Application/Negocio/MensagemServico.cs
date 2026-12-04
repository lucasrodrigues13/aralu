using Project.Application.Comum;
using Project.Domain.Modelos;

namespace Project.Application.Negocio;

public sealed record MensagemLeitura(Guid Id, string Nome, string Texto, IReadOnlyList<string> Parametros);

public sealed record SalvarMensagem(string? Nome, string? Texto);

public sealed class MensagemServico(IDados dados)
{
    public async Task<IReadOnlyList<MensagemLeitura>> ListarAsync(Guid contaId, string? nome, CancellationToken ct)
    {
        var modelos = await dados.ListarMensagensAsync(contaId, nome, ct);
        return modelos.Select(Ler).ToArray();
    }

    public async Task<Resultado<MensagemLeitura>> ObterAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var modelo = await dados.ObterMensagemAsync(contaId, id, ct);
        return modelo is null
            ? Resultado<MensagemLeitura>.Erro(Codigos.Indisponivel, "Indisponível.")
            : Resultado<MensagemLeitura>.Sucesso(Ler(modelo));
    }

    public async Task<Resultado<MensagemLeitura>> CriarAsync(Guid contaId, SalvarMensagem pedido, CancellationToken ct)
    {
        var montado = Montar(contaId, Guid.NewGuid(), pedido);
        if (!montado.Ok)
        {
            return Resultado<MensagemLeitura>.Erro(montado.Falha!.Codigo, montado.Falha.Mensagem);
        }

        await dados.InserirMensagemAsync(montado.Valor!, ct);
        return Resultado<MensagemLeitura>.Sucesso(Ler(montado.Valor!));
    }

    public async Task<Resultado<MensagemLeitura>> AtualizarAsync(Guid contaId, Guid id, SalvarMensagem pedido, CancellationToken ct)
    {
        var modelo = await dados.ObterMensagemAsync(contaId, id, ct);
        if (modelo is null)
        {
            return Resultado<MensagemLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var montado = Montar(contaId, modelo.Id, pedido);
        if (!montado.Ok)
        {
            return Resultado<MensagemLeitura>.Erro(montado.Falha!.Codigo, montado.Falha.Mensagem);
        }

        modelo.Nome = montado.Valor!.Nome;
        modelo.Texto = montado.Valor.Texto;
        await dados.SalvarMensagemAsync(ct);
        return Resultado<MensagemLeitura>.Sucesso(Ler(modelo));
    }

    public async Task<Resultado<MensagemLeitura>> ClonarAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var origem = await dados.ObterMensagemAsync(contaId, id, ct);
        if (origem is null)
        {
            return Resultado<MensagemLeitura>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        var copia = Copiar(origem, contaId, origem.Nome + " (cópia)");
        await dados.InserirMensagemAsync(copia, ct);
        return Resultado<MensagemLeitura>.Sucesso(Ler(copia));
    }

    /// <summary>Cópia completa, com ids novos, para a conta dada. Usada pelo clone da própria conta e pelo clone de modelo global (SPEC-084).</summary>
    public static ModeloMensagem Copiar(ModeloMensagem origem, Guid contaId, string nome)
    {
        var copia = new ModeloMensagem
        {
            Id = Guid.NewGuid(),
            ContaId = contaId,
            Nome = nome,
            Texto = origem.Texto,
        };

        return copia;
    }

    public async Task<Resultado<bool>> ExcluirAsync(Guid contaId, Guid id, CancellationToken ct)
    {
        var modelo = await dados.ObterMensagemAsync(contaId, id, ct);
        if (modelo is null)
        {
            return Resultado<bool>.Erro(Codigos.Indisponivel, "Indisponível.");
        }

        await dados.RemoverMensagemAsync(modelo, ct);
        return Resultado<bool>.Sucesso(true);
    }

    private static Resultado<ModeloMensagem> Montar(Guid contaId, Guid id, SalvarMensagem pedido)
    {
        var nome = Domain.Comum.Texto.Limpo(pedido.Nome);
        var texto = Domain.Comum.Texto.Limpo(pedido.Texto);
        if (nome is null)
        {
            return Resultado<ModeloMensagem>.Erro(Codigos.Validacao, "Informe o nome do modelo.");
        }

        if (texto is null)
        {
            return Resultado<ModeloMensagem>.Erro(Codigos.Validacao, "Informe o texto do modelo.");
        }

        return Resultado<ModeloMensagem>.Sucesso(new ModeloMensagem
        {
            Id = id,
            ContaId = contaId,
            Nome = nome,
            Texto = texto,
        });
    }

    public static MensagemLeitura Ler(ModeloMensagem modelo) =>
        new(modelo.Id, modelo.Nome, modelo.Texto, ParametrosMensagem.Todos);
}
