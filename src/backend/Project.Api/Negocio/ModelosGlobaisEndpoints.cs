using System.Security.Claims;
using Project.Api.Conta;
using Project.Application.Comum;
using Project.Application.Conta;
using Project.Domain.Equipe;
using Project.Domain.Modelos;
using Project.Infrastructure.Persistencia;

namespace Project.Api.Negocio;

public sealed record PublicarModeloGlobal(string? Descricao);

/// <summary>
/// Modelos globais (SPEC-084). A assinante lista, lê e clona os publicados; o Admin publica e despublica.
/// Não há rota de escrita de modelo aqui: o Admin edita o modelo global nas rotas comuns, operando como a conta vitrine.
/// </summary>
public static class ModelosGlobaisEndpoints
{
    public const string LimiteClone = "clone-modelo-global";

    public static void Mapear(WebApplication app)
    {
        var assinante = app.MapGroup("/api/v1/modelos-globais").RequireAuthorization(policy => policy.RequireRole(Papeis.Equipe));
        assinante.MapGet("", Listar);
        assinante.MapGet("/{tipo}/{id:guid}", Ler);
        assinante.MapGet("/{tipo}/{id:guid}/arquivos/{arquivoId:guid}", Arquivo);
        assinante.MapPost("/{tipo}/{id:guid}/clonar", Clonar).RequireRateLimiting(LimiteClone);

        // Sem o cabeçalho de conta: com ele o Admin estaria operando como uma conta, não administrando o catálogo.
        var admin = app.MapGroup("/api/v1/admin/modelos-globais").RequireAuthorization(policy => policy.RequireRole(Papeis.Admin));
        admin.MapGet("", ListarParaAdmin);
        admin.MapPut("/{tipo}/{id:guid}", Publicar);
        admin.MapDelete("/{tipo}/{id:guid}", Despublicar);
    }

    /// <summary>
    /// Quem pode ver (ou clonar, que é editar) cada tipo: o módulo do grupo de acesso, como na tela Modelos.
    /// Modelo de contrato é só do Dono, como a tela de modelos de contrato.
    /// </summary>
    public static bool Pode(ClaimsPrincipal usuario, TipoModeloGlobal tipo, AcaoModulo acao) => tipo switch
    {
        TipoModeloGlobal.Contrato => usuario.IsInRole(Papeis.Organizer),
        TipoModeloGlobal.ServicoFunil => EquipeEndpoints.Pode(usuario, Modulo.Funil, acao),
        TipoModeloGlobal.OrcamentoFunil => EquipeEndpoints.Pode(usuario, Modulo.OrcamentosContratos, acao),
        _ => EquipeEndpoints.Pode(usuario, Modulo.Modelos, acao),
    };

    private static async Task<IResult> Listar(string? tipo, ClaimsPrincipal usuario, ModelosGlobaisServico servico, CancellationToken ct)
    {
        TipoModeloGlobal[] pedidos;
        if (string.IsNullOrWhiteSpace(tipo))
        {
            pedidos = Enum.GetValues<TipoModeloGlobal>();
        }
        else if (TiposModeloGlobal.DaRota(tipo) is TipoModeloGlobal um)
        {
            pedidos = [um];
        }
        else
        {
            return Indisponivel();
        }

        // Tipo sem permissão fica de fora da lista, em vez de derrubar a tela inteira.
        var visiveis = pedidos.Where(item => Pode(usuario, item, AcaoModulo.Ver)).ToArray();
        return Results.Ok(await servico.ListarAsync(visiveis, ct));
    }

    private static async Task<IResult> Ler(string tipo, Guid id, ClaimsPrincipal usuario, ModelosGlobaisServico servico, CancellationToken ct)
    {
        if (TiposModeloGlobal.DaRota(tipo) is not TipoModeloGlobal oTipo)
        {
            return Indisponivel();
        }

        if (!Pode(usuario, oTipo, AcaoModulo.Ver))
        {
            return SemPermissao();
        }

        return await servico.LerAsync(oTipo, id, ct) is { } modelo ? Results.Ok(modelo) : Indisponivel();
    }

    private static async Task<IResult> Arquivo(string tipo, Guid id, Guid arquivoId, ClaimsPrincipal usuario, HttpContext http, ModelosGlobaisServico servico, CancellationToken ct)
    {
        if (TiposModeloGlobal.DaRota(tipo) is not TipoModeloGlobal oTipo)
        {
            return Indisponivel();
        }

        if (!Pode(usuario, oTipo, AcaoModulo.Ver))
        {
            return SemPermissao();
        }

        var aberto = await servico.AbrirArquivoAsync(oTipo, id, arquivoId, ct);
        if (aberto is null)
        {
            return Indisponivel();
        }

        http.Response.Headers.XContentTypeOptions = "nosniff";
        return Results.File(aberto.Conteudo, aberto.TipoConteudo);
    }

    private static async Task<IResult> Clonar(string tipo, Guid id, ClaimsPrincipal usuario, ModelosGlobaisServico servico, CancellationToken ct)
    {
        if (TiposModeloGlobal.DaRota(tipo) is not TipoModeloGlobal oTipo)
        {
            return Indisponivel();
        }

        if (!Pode(usuario, oTipo, AcaoModulo.Editar))
        {
            return SemPermissao();
        }

        // A conta é sempre a de quem chama, pelos claims: o pedido não escolhe para onde o clone vai.
        if (ContaAtual.De(usuario) is not Guid conta)
        {
            return Results.Json(new ErroResposta("autenticacao", "É preciso entrar para continuar."), statusCode: StatusCodes.Status401Unauthorized);
        }

        var resultado = await servico.ClonarAsync(conta, oTipo, id, ct);
        return resultado.Ok ? Results.Json(resultado.Valor, statusCode: StatusCodes.Status201Created) : Falha(resultado.Falha!);
    }

    private static async Task<IResult> ListarParaAdmin(ModelosGlobaisServico servico, CancellationToken ct) =>
        await servico.ListarParaAdminAsync(ct) is { } lista ? Results.Ok(lista) : Indisponivel();

    private static async Task<IResult> Publicar(string tipo, Guid id, PublicarModeloGlobal? pedido, ClaimsPrincipal usuario, ModelosGlobaisServico servico, CancellationToken ct)
    {
        if (TiposModeloGlobal.DaRota(tipo) is not TipoModeloGlobal oTipo || usuario.FindFirstValue(ClaimTypes.NameIdentifier) is not { Length: > 0 } usuarioId)
        {
            return Indisponivel();
        }

        var resultado = await servico.PublicarAsync(oTipo, id, pedido?.Descricao, usuarioId, ct);
        return resultado.Ok ? Results.Ok(resultado.Valor) : Falha(resultado.Falha!);
    }

    private static async Task<IResult> Despublicar(string tipo, Guid id, ModelosGlobaisServico servico, CancellationToken ct) =>
        TiposModeloGlobal.DaRota(tipo) is TipoModeloGlobal oTipo && await servico.DespublicarAsync(oTipo, id, ct)
            ? Results.NoContent()
            : Indisponivel();

    private static IResult Indisponivel() => Falha(new Falha(Codigos.Indisponivel, "Indisponível."));

    private static IResult SemPermissao() =>
        Results.Json(new ErroResposta("sem_permissao", "Você não tem permissão para este tipo de modelo. Fale com o responsável pela conta."), statusCode: StatusCodes.Status403Forbidden);

    private static IResult Falha(Falha falha) =>
        Results.Json(
            new ErroResposta(falha.Codigo, falha.Mensagem),
            statusCode: falha.Codigo == Codigos.Indisponivel ? StatusCodes.Status404NotFound : StatusCodes.Status400BadRequest);
}
