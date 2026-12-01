using System.Security.Cryptography;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Project.Application.Comum;
using Project.Application.Conta;
using Project.Infrastructure.Assinaturas;

namespace Project.Api.Conta;

/// <summary>Assinatura da conta (SPEC-062 parte B): situação, assinar pelo Asaas, faturas, cancelar e avisos do Asaas.</summary>
public sealed record CancelarPedido(string? Caso);

public static class AssinaturaEndpoints
{
    public const string CabecalhoTokenAsaas = "asaas-access-token";

    private static readonly string[] SoDono = [Papeis.Organizer];

    public static void Mapear(WebApplication app)
    {
        // Toda a equipe lê a situação (barra de trial, tela de bloqueio); só o Dono assina e cancela (R5).
        app.MapGet("/api/v1/assinatura", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta => await s.SituacaoAsync(conta, Relogio.Agora, ct) is { } situacao ? Results.Ok(situacao) : Results.NoContent()))
            .RequireAuthorization(policy => policy.RequireRole(Papeis.Equipe));

        var dono = app.MapGroup("/api/v1/assinatura").RequireAuthorization(policy => policy.RequireRole(SoDono));
        dono.MapPost("/assinar", Assinar);
        // Cancelou e ainda está no período pago: volta a recorrência sem cobrar agora.
        dono.MapPost("/reativar", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta =>
            {
                var r = await s.ReativarAsync(conta, Relogio.Agora, ct);
                return r.Ok ? Results.Ok(r.Valor) : Erro(r.Falha!, s.UltimoDiagnostico);
            }));
        // SPEC-070: prévia do cancelamento (caso, valor do estorno e datas) antes de o Dono confirmar. Não muda nada.
        dono.MapGet("/cancelamento", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta => Resposta(await s.CancelamentoAsync(conta, Relogio.Agora, ct))));
        dono.MapPost("/cancelar", (CancelarPedido? pedido, ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta =>
            {
                var r = await s.CancelarAsync(conta, pedido?.Caso, u.FindFirstValue(ClaimTypes.NameIdentifier) ?? "", Relogio.Agora, ct);
                if (r.Ok)
                {
                    return Results.Ok(r.Valor);
                }

                // O caso mudou entre a prévia e a confirmação: devolve a prévia nova, sem ter feito nada.
                return r.Falha!.Codigo == AssinaturaServico.CancelamentoMudouCodigo && s.PreviaNova is { } nova
                    ? Results.Json(
                        new
                        {
                            code = r.Falha.Codigo,
                            message = r.Falha.Mensagem,
                            nova.Caso,
                            nova.ValorEstorno,
                            nova.FormaPagamento,
                            nova.PrazoEstornoAte,
                            nova.AcessoAte,
                            nova.TrialTerminaEm,
                            nova.CobrancasEstorno,
                            nova.VencidaEm,
                        },
                        statusCode: StatusCodes.Status409Conflict)
                    : Erro(r.Falha, s.UltimoDiagnostico);
            }));
        // SPEC-065: troca de plano pelo Dono. Prévia calculada aqui; upgrade cobra a diferença, downgrade agenda.
        dono.MapGet("/trocas", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta => Results.Ok(await s.TrocasAsync(conta, Relogio.Agora, ct))));
        dono.MapPost("/trocar-plano", (TrocaPedido pedido, ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta =>
            {
                var r = await s.TrocarPlanoAsync(conta, pedido, Relogio.Agora, ct);
                return r.Ok ? Results.Ok(r.Valor) : Erro(r.Falha!, s.UltimoDiagnostico);
            }));
        dono.MapPost("/desistir-troca", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta =>
            {
                var r = await s.DesistirDaTrocaAsync(conta, Relogio.Agora, ct);
                return r.Ok ? Results.Ok(new { diagnostico = r.Valor }) : Erro(r.Falha!, null);
            }));
        dono.MapGet("/faturas", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta => Results.Ok(await s.FaturasAsync(conta, ct))));
        dono.MapGet("/diagnostico", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta => await s.EventosParaDiagnosticoAsync(conta, ct) is { } eventos ? Results.Ok(eventos) : Results.NotFound()));

        // Planos que o Dono pode escolher (§6 B1) e recursos que o plano da conta libera (RF-119).
        dono.MapGet("/planos", (ClaimsPrincipal u, PlanosAdminServico s, CancellationToken ct) =>
            ComConta(u, async conta => Results.Ok(await s.ParaAssinarAsync(conta, ct))));
        app.MapGet("/api/v1/assinatura/recursos", (ClaimsPrincipal u, AssinaturaServico s, CancellationToken ct) =>
            ComConta(u, async conta => Results.Ok((await s.RecursosAsync(conta, ct)).Select(item => new { recurso = item.Key.ToString(), limite = item.Value }))))
            .RequireAuthorization(policy => policy.RequireRole(Papeis.Equipe));

        // Admin da plataforma (parte D): catálogo de planos e enquadramento de contas. RF-118, RF-120.
        var admin = app.MapGroup("/api/v1/admin").RequireAuthorization(policy => policy.RequireRole(Papeis.Admin));
        admin.MapGet("/planos", async (PlanosAdminServico s, CancellationToken ct) => Results.Ok(await s.ListarAsync(ct)));
        admin.MapPost("/planos", async (PlanoPedido pedido, PlanosAdminServico s, CancellationToken ct) =>
            Resposta(await s.SalvarAsync(null, pedido, Relogio.Agora, ct), StatusCodes.Status201Created));
        admin.MapPut("/planos/{id:guid}", async (Guid id, PlanoPedido pedido, PlanosAdminServico s, CancellationToken ct) =>
            Resposta(await s.SalvarAsync(id, pedido, Relogio.Agora, ct)));

        // Links de cadastro com trial e desconto (ex.: parceiras fundadoras).
        admin.MapGet("/convites", async (ConvitesPromocionaisServico s, CancellationToken ct) => Results.Ok(await s.ListarAsync(ct)));
        admin.MapPost("/convites", async (ConvitePedido pedido, ConvitesPromocionaisServico s, CancellationToken ct) =>
            Resposta(await s.SalvarAsync(null, pedido, Relogio.Agora, ct), StatusCodes.Status201Created));
        admin.MapPut("/convites/{id:guid}", async (Guid id, ConvitePedido pedido, ConvitesPromocionaisServico s, CancellationToken ct) =>
            Resposta(await s.SalvarAsync(id, pedido, Relogio.Agora, ct)));

        admin.MapGet("/contas/{contaId:guid}/assinatura", async (Guid contaId, PlanosAdminServico s, CancellationToken ct) =>
            await s.ContaAsync(contaId, ct) is { } conta ? Results.Ok(conta) : Results.NotFound());
        admin.MapPost("/contas/{contaId:guid}/assinatura/{tipo}", async (Guid contaId, string tipo, AjustePedido pedido, ClaimsPrincipal u, PlanosAdminServico s, CancellationToken ct) =>
        {
            var nome = tipo.ToLowerInvariant() switch
            {
                "plano" => "Plano",
                "valor" => "Valor",
                "desconto" => "Desconto",
                "trial" => "Trial",
                _ => null,
            };
            return nome is null
                ? Results.NotFound()
                : Resposta(await s.AjustarAsync(contaId, nome, pedido, u.FindFirstValue(ClaimTypes.NameIdentifier) ?? "", Relogio.Agora, ct));
        });

        // Aviso do Asaas: público, autenticado pelo token do webhook. Responde 200 rápido; repetido não muda nada (T16).
        app.MapPost("/api/v1/webhooks/asaas", ReceberAviso);

        // Validação de saque do Asaas: o app não faz saques pela API, então todo pedido é recusado.
        // Um pedido aqui indica uso da chave de API fora do app (chave vazada).
        app.MapPost("/api/v1/webhooks/asaas/saque", RecusarSaque);
    }

    public const string MotivoSaqueRecusado = "A Aralu não faz saques pela API. Pedido recusado automaticamente.";

    private static async Task<IResult> RecusarSaque(HttpRequest request, IOptions<AsaasOpcoes> opcoes, ILoggerFactory logs, CancellationToken ct)
    {
        var log = logs.CreateLogger("asaas");
        var esperado = opcoes.Value.SaqueToken;
        if (!string.IsNullOrWhiteSpace(esperado)
            && !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(request.Headers[CabecalhoTokenAsaas].ToString()), Encoding.UTF8.GetBytes(esperado)))
        {
            log.LogWarning("Validação de saque do Asaas recusada: token ausente ou diferente.");
            return Results.Unauthorized();
        }

        // Qualquer corpo é recusado; a leitura serve só para o log dizer o que foi tentado.
        string? tipo = null, id = null, valor = null;
        try
        {
            using var leitor = new StreamReader(request.Body);
            var corpo = System.Text.Json.Nodes.JsonNode.Parse(await leitor.ReadToEndAsync(ct));
            tipo = corpo?["type"]?.ToString();
            var operacao = tipo is null ? null : corpo?[ObjetoDoSaque(tipo)];
            id = operacao?["id"]?.ToString();
            valor = operacao?["value"]?.ToString();
        }
        catch (Exception erro) when (erro is System.Text.Json.JsonException or InvalidOperationException)
        {
            // Corpo inválido ou fora do formato: recusa do mesmo jeito.
        }

        log.LogError(
            "Saque pela API do Asaas recusado: tipo {Tipo}, id {Id}, valor {Valor}. O app não faz saques; confira se a chave de API vazou.",
            Curto(tipo), Curto(id), Curto(valor));
        return Results.Ok(new { status = "REFUSED", refuseReason = MotivoSaqueRecusado });
    }

    /// <summary>Nome do objeto da operação no corpo, conforme o campo type (docs do Asaas).</summary>
    private static string ObjetoDoSaque(string tipo) => tipo switch
    {
        "TRANSFER" => "transfer",
        "BILL" => "bill",
        "PIX_QR_CODE" => "pixQrCode",
        "MOBILE_PHONE_RECHARGE" => "mobilePhoneRecharge",
        "PIX_REFUND" => "pixRefund",
        "PAYMENT_SPLIT" => "paymentSplit",
        _ => "-",
    };

    private static string Curto(string? texto) => texto is null ? "-" : texto.Length > 80 ? texto[..80] : texto;

    private static Task<IResult> Assinar(AssinarPedido pedido, ClaimsPrincipal usuario, AssinaturaServico servico, CancellationToken ct) =>
        ComConta(usuario, async conta =>
        {
            var email = usuario.FindFirstValue(ClaimTypes.Email) ?? usuario.FindFirstValue("email") ?? "";
            var resultado = await servico.AssinarAsync(conta, email, pedido, Relogio.Agora, ct);
            return resultado.Ok ? Results.Ok(resultado.Valor) : Erro(resultado.Falha!, servico.UltimoDiagnostico);
        });

    private static async Task<IResult> ReceberAviso(HttpRequest request, AssinaturaServico servico, IOptions<AsaasOpcoes> opcoes, ILoggerFactory logs, CancellationToken ct)
    {
        var esperado = opcoes.Value.WebhookToken;
        var recebido = request.Headers[CabecalhoTokenAsaas].ToString();
        if (string.IsNullOrWhiteSpace(esperado)
            || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(recebido), Encoding.UTF8.GetBytes(esperado)))
        {
            logs.CreateLogger("asaas").LogWarning("Aviso do Asaas recusado: token do webhook ausente ou diferente.");
            return Results.Unauthorized();
        }

        using var leitor = new StreamReader(request.Body);
        var corpo = await leitor.ReadToEndAsync(ct);
        try
        {
            var novo = await servico.ReceberAvisoAsync(corpo, Relogio.Agora, ct);
            return Results.Ok(new { recebido = true, repetido = !novo });
        }
        catch (System.Text.Json.JsonException)
        {
            return Results.BadRequest(new ErroResposta(Codigos.Validacao, "Aviso inválido."));
        }
    }

    /// <summary>
    /// RF-121: a ação exige que o plano da conta libere o recurso E que o grupo da pessoa permita o módulo.
    /// Uso: <c>app.MapPost(...).ExigirRecurso(RecursoPlano.LigacoesIa, Modulo.Funil, AcaoModulo.Editar)</c>.
    /// </summary>
    public static RouteHandlerBuilder ExigirRecurso(this RouteHandlerBuilder rota, Project.Domain.Assinaturas.RecursoPlano recurso, Project.Domain.Equipe.Modulo modulo, Project.Domain.Equipe.AcaoModulo acao) =>
        rota.AddEndpointFilter(async (contexto, proximo) =>
        {
            var http = contexto.HttpContext;
            var falta = await FaltaRecursoAsync(http.User, http.RequestServices.GetRequiredService<AssinaturaServico>(), recurso, modulo, acao, http.RequestAborted);
            return falta is null ? await proximo(contexto) : Results.Json(new ErroResposta("recurso_fora_do_plano", falta), statusCode: StatusCodes.Status403Forbidden);
        });

    /// <summary>Nulo quando pode; senão, a mensagem do que falta (§14).</summary>
    public static async Task<string?> FaltaRecursoAsync(ClaimsPrincipal usuario, AssinaturaServico servico, Project.Domain.Assinaturas.RecursoPlano recurso, Project.Domain.Equipe.Modulo modulo, Project.Domain.Equipe.AcaoModulo acao, CancellationToken ct)
    {
        if (ContaAtual.De(usuario) is not { } conta)
        {
            return "Entre na conta para usar este recurso.";
        }

        if (!(await servico.RecursosAsync(conta, ct)).ContainsKey(recurso))
        {
            var plano = await servico.PlanoQueLiberaAsync(recurso, ct);
            return plano is null ? "Este recurso ainda não está disponível em nenhum plano." : $"Este recurso está disponível no plano {plano}.";
        }

        return EquipeEndpoints.Pode(usuario, modulo, acao)
            ? null
            : $"Você não tem permissão para {PermissaoPorRota.Verbo(acao)} em {PermissaoPorRota.Nome(modulo)}. Fale com o responsável pela conta.";
    }

    private static IResult Resposta<T>(Resultado<T> r, int status = StatusCodes.Status200OK) =>
        r.Ok ? Results.Json(r.Valor, statusCode: status) : Erro(r.Falha!, null);

    private static async Task<IResult> ComConta(ClaimsPrincipal usuario, Func<Guid, Task<IResult>> acao) =>
        ContaAtual.De(usuario) is { } conta ? await acao(conta) : Results.Unauthorized();

    private static IResult Erro(Falha falha, IReadOnlyList<PassoAsaas>? diagnostico) =>
        Results.Json(
            new { code = falha.Codigo, message = falha.Mensagem, diagnostico },
            statusCode: falha.Codigo switch
            {
                Codigos.Indisponivel => StatusCodes.Status404NotFound,
                AssinaturaServico.CancelamentoMudouCodigo => StatusCodes.Status409Conflict,
                AssinaturaServico.ErroAsaasCodigo => StatusCodes.Status502BadGateway,
                _ => StatusCodes.Status400BadRequest,
            });
}
