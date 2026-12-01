using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Project.Application.Comum;
using Project.Domain.Assinaturas;
using Project.Domain.Comum;
using Project.Infrastructure.Persistencia;

namespace Project.Infrastructure.Assinaturas;

/// <summary>Uma cobrança que o cancelamento vai estornar. Sem id: a rota não expõe cobrança (SPEC-070 A1).</summary>
public sealed record CobrancaEstornoLeitura(string Origem, decimal Valor);

/// <summary>Prévia do cancelamento (SPEC-070 §7.1). Não muda nada.</summary>
public sealed record CancelamentoPrevia(
    string Caso,
    decimal ValorEstorno,
    string? FormaPagamento,
    DateOnly? PrazoEstornoAte,
    DateOnly? AcessoAte,
    DateOnly? TrialTerminaEm,
    IReadOnlyList<CobrancaEstornoLeitura> CobrancasEstorno,
    DateOnly? VencidaEm);

public sealed record EstornoResposta(decimal Valor, string Situacao);

/// <summary>Resposta do cancelamento (SPEC-070 §7.2).</summary>
public sealed record CancelamentoResposta(string Mensagem, string Caso, EstornoResposta? Estorno, DateOnly? AcessoAte, IReadOnlyList<PassoAsaas>? Diagnostico);

/// <summary>Estorno de uma cobrança, para o Admin (SPEC-070 §7.5 e A5). O id do Asaas só sai na rota de Admin.</summary>
public sealed record EstornoAdminLeitura(string Origem, decimal Valor, string Situacao, DateTimeOffset SolicitadoEm, DateTimeOffset? ConcluidoEm, int Tentativas, string? Erro, string CobrancaAsaasId);

public sealed partial class AssinaturaServico
{
    public const string CancelamentoMudouCodigo = "cancelamento_mudou";

    public const string DescricaoEstorno = "Arrependimento (CDC art. 49)";

    private static readonly CultureInfo Br = CultureInfo.GetCultureInfo("pt-BR");

    private static readonly string[] StatusPagos = ["CONFIRMED", "RECEIVED"];

    /// <summary>Prévia nova quando o cancelamento responde 409: o caso mudou entre a prévia e a confirmação.</summary>
    public CancelamentoPrevia? PreviaNova { get; private set; }

    private sealed record PlanoDeCancelamento(CasoCancelamento Caso, CancelamentoPrevia Previa, IReadOnlyList<CobrancaAssinatura> Estornar);

    /// <summary>Prévia do cancelamento (SPEC-070 §5.1 a §5.3): o caso, o valor e as datas. O servidor decide; o navegador só mostra.</summary>
    public async Task<Resultado<CancelamentoPrevia>> CancelamentoAsync(Guid contaId, DateTimeOffset agora, CancellationToken ct)
    {
        var assinatura = await DaContaAsync(contaId, ct, rastrear: false);
        if (!PodeCancelar(assinatura))
        {
            return Resultado<CancelamentoPrevia>.Erro(Codigos.Validacao, SemAssinaturaAtiva);
        }

        var plano = await PlanejarCancelamentoAsync(assinatura!, agora, ct);
        return Resultado<CancelamentoPrevia>.Sucesso(plano.Previa);
    }

    private const string SemAssinaturaAtiva = "Não há assinatura ativa para cancelar.";

    private static bool PodeCancelar(Assinatura? assinatura) =>
        assinatura?.AsaasSubscriptionId is not null && assinatura.Situacao != SituacaoAssinatura.Cancelada;

    private async Task<PlanoDeCancelamento> PlanejarCancelamentoAsync(Assinatura assinatura, DateTimeOffset agora, CancellationToken ct)
    {
        var cobrancas = await banco.CobrancasAssinatura.IgnoreQueryFilters()
            .Where(item => item.ContaId == assinatura.ContaId && (item.PagaEm != null || item.Status == "OVERDUE"))
            .ToListAsync(ct);

        // O estorno vale uma vez por conta, só para a 1ª compra (decisão do dono, 29/11): a contratação é a que está gravada na conta.
        var contratacao = assinatura.CobrancaContratacaoId is { } id ? cobrancas.FirstOrDefault(item => item.AsaasPaymentId == id) : null;
        var paga = contratacao is { PagaEm: not null, EstornoSolicitadoEm: null } && StatusPagos.Contains(contratacao.Status) && !SituacaoEstorno.Estornada(contratacao);
        var dentroDoPrazo = paga && PrazoArrependimento.Dentro(contratacao!.PagaEm!.Value, contratacao.Vencimento, agora);
        var disponivel = dentroDoPrazo && assinatura.Situacao == SituacaoAssinatura.Ativa;

        var estornar = new List<CobrancaAssinatura>();
        if (disponivel)
        {
            estornar.Add(contratacao!);
            // Upgrade pago depois da contratação, dentro do prazo, também volta (regra 4). Fora do prazo, nada é estornado.
            estornar.AddRange(cobrancas
                .Where(item => item.Origem == OrigemCobranca.Upgrade && item.PagaEm >= contratacao!.PagaEm && item.EstornoSolicitadoEm is null
                    && StatusPagos.Contains(item.Status) && !SituacaoEstorno.Estornada(item))
                .OrderBy(item => item.PagaEm));
        }

        var caso = PrazoArrependimento.Caso(assinatura, agora, disponivel);
        var ultimoDiaDoTeste = HorarioBrasil.Data(assinatura.TrialTerminaEm).AddDays(-1);
        var noTeste = caso is CasoCancelamento.TesteSemCobranca or CasoCancelamento.TesteComEstorno;
        DateOnly? acessoAte = caso switch
        {
            CasoCancelamento.TesteSemCobranca or CasoCancelamento.TesteComEstorno => ultimoDiaDoTeste,
            CasoCancelamento.SemEstorno when assinatura.Situacao == SituacaoAssinatura.Ativa => assinatura.PagoAte,
            _ => null,
        };
        DateOnly? vencidaEm = caso == CasoCancelamento.EmAtraso
            ? cobrancas.Where(item => item.Status == "OVERDUE").Select(item => (DateOnly?)item.Vencimento).Min() ?? assinatura.ProximoVencimento
            : null;
        DateOnly? prazoAte = contratacao is { PagaEm: not null } && contratacao.EstornoSolicitadoEm is null && !SituacaoEstorno.Estornada(contratacao)
            ? PrazoArrependimento.Fim(contratacao.PagaEm.Value, contratacao.Vencimento)
            : null;
        var forma = (estornar.Count > 0 ? estornar[0].FormaPagamento : null) ?? assinatura.FormaPagamento;

        var previa = new CancelamentoPrevia(
            caso.ToString(),
            estornar.Sum(item => item.Valor),
            forma?.ToString(),
            prazoAte,
            acessoAte,
            noTeste ? ultimoDiaDoTeste : null,
            estornar.Select(item => new CobrancaEstornoLeitura(item.Origem, item.Valor)).ToList(),
            vencidaEm);
        return new PlanoDeCancelamento(caso, previa, estornar);
    }

    /// <summary>
    /// Cancelamento (SPEC-062 §7 e SPEC-070 §5.4). <paramref name="casoConfirmado"/> é o que o navegador mostrou: se o servidor
    /// calcula outro agora, responde "cancelamento_mudou" e não faz nada. O estorno é pedido depois de a conta ficar cancelada,
    /// e uma falha dele não desfaz o cancelamento (§5.6).
    /// </summary>
    public async Task<Resultado<CancelamentoResposta>> CancelarAsync(Guid contaId, string? casoConfirmado, string usuarioId, DateTimeOffset agora, CancellationToken ct)
    {
        PreviaNova = null;
        if (casoConfirmado is null || !Enum.GetNames<CasoCancelamento>().Contains(casoConfirmado) || !Enum.TryParse<CasoCancelamento>(casoConfirmado, out var confirmado))
        {
            return Resultado<CancelamentoResposta>.Erro(Codigos.Validacao, "Informe o caso do cancelamento que você viu.");
        }

        var assinatura = await DaContaAsync(contaId, ct, rastrear: true);
        if (!PodeCancelar(assinatura) || assinatura is null)
        {
            return Resultado<CancelamentoResposta>.Erro(Codigos.Validacao, SemAssinaturaAtiva);
        }

        var plano = await PlanejarCancelamentoAsync(assinatura, agora, ct);
        if (plano.Caso != confirmado)
        {
            PreviaNova = plano.Previa;
            return Resultado<CancelamentoResposta>.Erro(CancelamentoMudouCodigo, "As condições do cancelamento mudaram. Confira antes de confirmar.");
        }

        var passos = new List<PassoAsaas>();
        var id = assinatura.AsaasSubscriptionId!;
        try
        {
            // SPEC-065 §7: upgrade pendente sai (a cobrança avulsa é removida) e downgrade agendado é descartado.
            if (assinatura.UpgradeCobrancaId is { } upgrade)
            {
                await asaas.RemoverCobrancaAsync(upgrade, passos, ct);
            }

            assinatura.DescartarTroca();

            // Só desativa a recorrência; a cobrança futura já gerada é removida para não ficar "aguardando pagamento".
            await asaas.CancelarAssinaturaAsync(id, passos, ct);
            var cobrancas = await asaas.CobrancasDaAssinaturaAsync(id, passos, ct);
            foreach (var cobranca in cobrancas.Where(item => item.Status == "PENDING"))
            {
                await asaas.RemoverCobrancaAsync(cobranca.Id, passos, ct);
                await GuardarCobrancaAsync(assinatura, cobranca, agora, ct);
            }

            // Inclui as que ficaram pendentes aqui de assinaturas antigas, já removidas no Asaas.
            var pendentes = banco.CobrancasAssinatura.Local.Where(item => item.ContaId == contaId && item.Status == "PENDING")
                .Concat(await banco.CobrancasAssinatura.IgnoreQueryFilters().Where(item => item.ContaId == contaId && item.Status == "PENDING").ToListAsync(ct))
                .Distinct()
                .ToList();
            foreach (var pendente in pendentes)
            {
                pendente.Status = "DELETED";
            }
        }
        catch (Exception erro) when (erro is ErroAsaas or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            // Asaas fora do ar ou sem resposta também é 502 "asaas" (spec 7.2, card #123), não 500.
            UltimoDiagnostico = Diagnostico(passos);
            banco.DescartarAlteracoes();
            var mensagem = erro is ErroAsaas ? erro.Message : "Não foi possível falar com o Asaas agora. Tente de novo em alguns minutos.";
            return Resultado<CancelamentoResposta>.Erro(ErroAsaasCodigo, mensagem);
        }

        var comEstorno = plano.Estornar.Count > 0;
        await using var transacao = await banco.Database.BeginTransactionAsync(ct);
        if (comEstorno)
        {
            // Marcação condicional (§5.4 passo 3): dois pedidos ao mesmo tempo marcam uma vez só; o outro termina aqui, sem chamar o Asaas.
            foreach (var cobranca in plano.Estornar)
            {
                var gravadas = await banco.CobrancasAssinatura.IgnoreQueryFilters()
                    .Where(item => item.Id == cobranca.Id && item.EstornoSolicitadoEm == null)
                    .ExecuteUpdateAsync(set => set.SetProperty(item => item.EstornoSolicitadoEm, agora.ToUniversalTime()), ct);
                if (gravadas == 0)
                {
                    await transacao.RollbackAsync(ct);
                    banco.DescartarAlteracoes();
                    return Resultado<CancelamentoResposta>.Erro(Codigos.Validacao, SemAssinaturaAtiva);
                }
            }
        }

        var estavaPaga = assinatura.Situacao is SituacaoAssinatura.Ativa or SituacaoAssinatura.EmAtraso;
        if (comEstorno)
        {
            // O acesso do período pago acaba junto com o estorno: sem PagoAte nem próximo vencimento, "Reativar" não aparece
            // e ninguém volta sem pagar. Assinar de novo cria outra assinatura, sem novo teste.
            assinatura.Situacao = plano.Caso == CasoCancelamento.TesteComEstorno ? SituacaoAssinatura.Trial : SituacaoAssinatura.Bloqueada;
            assinatura.PagoAte = null;
            assinatura.ProximoVencimento = null;
            assinatura.AsaasSubscriptionId = null;
        }
        else if (estavaPaga)
        {
            assinatura.Situacao = SituacaoAssinatura.Cancelada;
        }
        else
        {
            // Cancelou ainda no trial: o trial segue até o fim, sem cobrança.
            assinatura.Situacao = agora < assinatura.TrialTerminaEm ? SituacaoAssinatura.Trial : SituacaoAssinatura.Expirada;
            assinatura.AsaasSubscriptionId = null;
        }

        assinatura.CanceladaEm = agora;
        assinatura.AtualizadaEm = agora;
        if (comEstorno)
        {
            banco.AlteracoesAssinatura.Add(new AlteracaoAssinatura
            {
                Id = Guid.NewGuid(),
                ContaId = contaId,
                AssinaturaId = assinatura.Id,
                Tipo = "Estorno",
                ValorNovo = plano.Previa.ValorEstorno,
                Detalhe = $"{plano.Estornar.Count} {(plano.Estornar.Count == 1 ? "cobrança" : "cobranças")} · prazo até {plano.Previa.PrazoEstornoAte?.ToString("dd/MM/yyyy", Br)}",
                Motivo = DescricaoEstorno,
                FeitoPorUsuarioId = usuarioId,
                FeitoEm = agora,
            });
        }

        await banco.SaveChangesAsync(ct);
        await transacao.CommitAsync(ct);

        EstornoResposta? estorno = null;
        if (comEstorno)
        {
            foreach (var cobranca in plano.Estornar)
            {
                await banco.Entry(cobranca).ReloadAsync(ct);
                await PedirEstornoAsync(cobranca, passos, agora, ct);
            }

            var situacoes = plano.Estornar.Select(item => SituacaoEstorno.De(item)!).ToList();
            var situacao = situacoes.Contains(SituacaoEstorno.Pendente) ? SituacaoEstorno.Pendente
                : situacoes.Contains(SituacaoEstorno.EmAndamento) ? SituacaoEstorno.EmAndamento
                : SituacaoEstorno.Concluido;
            estorno = new EstornoResposta(plano.Previa.ValorEstorno, situacao);

            await avisos.EstornoSolicitadoAsync(assinatura, plano.Previa.ValorEstorno, plano.Previa.FormaPagamento is { } f && Enum.TryParse<FormaPagamento>(f, out var forma) ? forma : null, agora, ct);
            await banco.SaveChangesAsync(ct);
        }

        var resposta = new CancelamentoResposta(Mensagem(plano.Caso, plano.Previa, estorno), plano.Caso.ToString(), estorno, plano.Previa.AcessoAte, Diagnostico(passos));
        return Resultado<CancelamentoResposta>.Sucesso(resposta);
    }

    private static string Mensagem(CasoCancelamento caso, CancelamentoPrevia previa, EstornoResposta? estorno)
    {
        if (estorno is not null)
        {
            return estorno.Situacao == SituacaoEstorno.Pendente
                ? $"Assinatura cancelada. O estorno de {Dinheiro(estorno.Valor)} está em andamento. Acompanhe em Faturas."
                : $"Assinatura cancelada. Pedimos o estorno de {Dinheiro(estorno.Valor)}.";
        }

        return caso switch
        {
            CasoCancelamento.TesteSemCobranca => $"Assinatura cancelada. O teste segue até {previa.AcessoAte?.ToString("dd/MM/yyyy", Br)}.",
            CasoCancelamento.SemEstorno when previa.AcessoAte is not null => $"Assinatura cancelada. A conta segue liberada até {previa.AcessoAte?.ToString("dd/MM/yyyy", Br)}.",
            CasoCancelamento.EmAtraso => "Assinatura cancelada. A fatura vencida foi cancelada.",
            _ => "Assinatura cancelada.",
        };
    }

    private static string Dinheiro(decimal valor) => $"R$ {valor.ToString("N2", Br)}";

    /// <summary>
    /// Pede o estorno de uma cobrança já marcada (SPEC-070 §5.4 passo 5 e §5.6). Antes, consulta o Asaas: se já está estornada ou
    /// em estorno, só grava o status. Falha do Asaas conta uma tentativa e guarda só a mensagem; o cancelamento não volta atrás.
    /// </summary>
    private async Task PedirEstornoAsync(CobrancaAssinatura cobranca, List<PassoAsaas> passos, DateTimeOffset agora, CancellationToken ct, bool consultarAntes = false)
    {
        try
        {
            if (consultarAntes)
            {
                var atual = await asaas.CobrancaAsync(cobranca.AsaasPaymentId, passos, ct);
                if (atual.Status.StartsWith("REFUND", StringComparison.Ordinal))
                {
                    GravarStatusDoEstorno(cobranca, atual.Status, agora);
                    return;
                }
            }

            var resposta = await asaas.EstornarCobrancaAsync(cobranca.AsaasPaymentId, DescricaoEstorno, passos, ct);
            GravarStatusDoEstorno(cobranca, resposta.Status, agora);
        }
        catch (Exception erro) when (erro is ErroAsaas or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            cobranca.EstornoTentativas++;
            var mensagem = erro is ErroAsaas ? erro.Message : "Asaas fora do ar.";
            cobranca.EstornoErro = mensagem.Length > 500 ? mensagem[..500] : mensagem;
            // Sem nome, e-mail nem CPF/CNPJ: só ids técnicos, a tentativa e a mensagem do Asaas (§5.6).
            logs.LogWarning("Estorno da cobrança {Cobranca} da conta {Conta} falhou na tentativa {Tentativa}: {Erro}", cobranca.AsaasPaymentId, cobranca.ContaId, cobranca.EstornoTentativas, cobranca.EstornoErro);
        }

        await banco.SaveChangesAsync(ct);
    }

    private static void GravarStatusDoEstorno(CobrancaAssinatura cobranca, string status, DateTimeOffset agora)
    {
        cobranca.Status = status;
        cobranca.EstornoErro = null;
        if (status == "REFUNDED")
        {
            cobranca.EstornadaEm ??= agora;
        }
    }

    /// <summary>
    /// Tenta de novo os estornos pedidos que o Asaas não aceitou (SPEC-070 §5.6), até <see cref="SituacaoEstorno.TentativasMaximas"/>.
    /// Roda no job de hora em hora. Devolve quantos foram aceitos agora.
    /// </summary>
    public async Task<int> ReprocessarEstornosPendentesAsync(CancellationToken ct)
    {
        var agora = Relogio.Agora;
        var pendentes = await banco.CobrancasAssinatura.IgnoreQueryFilters()
            .Where(item => item.EstornoSolicitadoEm != null && item.EstornadaEm == null && item.EstornoTentativas < SituacaoEstorno.TentativasMaximas)
            .OrderBy(item => item.EstornoSolicitadoEm)
            .ToListAsync(ct);
        var aceitos = 0;
        foreach (var cobranca in pendentes.Where(item => !item.Status.StartsWith("REFUND", StringComparison.Ordinal)))
        {
            var tentativas = cobranca.EstornoTentativas;
            await PedirEstornoAsync(cobranca, [], agora, ct, consultarAntes: true);
            aceitos += cobranca.EstornoTentativas == tentativas ? 1 : 0;
        }

        return aceitos;
    }

    /// <summary>Verdadeiro quando a conta foi cancelada com estorno e ainda não assinou de novo (SPEC-070 §7.3 e A2).</summary>
    private async Task<bool> CanceladaComEstornoAsync(Assinatura assinatura, CancellationToken ct) =>
        assinatura.CanceladaEm is { } canceladaEm
        && await banco.CobrancasAssinatura.AsNoTracking().IgnoreQueryFilters()
            .AnyAsync(item => item.ContaId == assinatura.ContaId && item.EstornoSolicitadoEm == canceladaEm, ct);

}
