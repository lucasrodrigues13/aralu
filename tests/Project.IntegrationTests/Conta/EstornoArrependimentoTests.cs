using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Project.Domain.Assinaturas;
using Project.Infrastructure.Assinaturas;
using Project.Infrastructure.Conta;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Conta;

/// <summary>
/// SPEC-070: estorno no prazo de arrependimento com o Asaas simulado. O prazo é deslocado no banco (pagamento e vencimento
/// N dias atrás), porque a rota usa o relógio real.
/// </summary>
public partial class AssinaturaAsaasTests
{
    private const string AssuntoEstorno = "Pedimos o estorno da sua assinatura";

    private static DateOnly Hoje() => Project.Domain.Comum.HorarioBrasil.Data(DateTimeOffset.UtcNow);

    private AsaasDeTeste Asaas => _banco.Fabrica.Asaas;

    /// <summary>Zera o Asaas simulado e fecha os estornos que outros testes deixaram pendentes (o banco é compartilhado e o job olha todas as contas).</summary>
    private async Task LimparAsaas()
    {
        Asaas.FalhasDeEstorno = 0;
        Asaas.StatusDoEstorno = "REFUNDED";
        Asaas.AoCancelar = null;
        await using var banco = Banco();
        await banco.CobrancasAssinatura.IgnoreQueryFilters()
            .Where(item => item.EstornoSolicitadoEm != null && item.EstornadaEm == null)
            .ExecuteUpdateAsync(set => set.SetProperty(item => item.EstornadaEm, DateTimeOffset.UtcNow));
    }

    /// <summary>
    /// Conta que assinou e pagou a 1ª cobrança. Fora do teste (<paramref name="noTeste"/> falso), o teste acabou há 26 dias e a
    /// cobrança vence no dia da assinatura; o pagamento e o vencimento voltam <paramref name="diasDesdeOPagamento"/> dias.
    /// No teste, a cobrança vence no último dia do teste e é paga agora (antes do vencimento).
    /// </summary>
    private async Task<(HttpClient Dona, Guid ContaId, string AssinaturaId, string PagamentoId)> Contratada(int diasDesdeOPagamento, string forma = "pix", bool noTeste = false)
    {
        var (dona, contaId) = await EntrarDono();
        if (!noTeste)
        {
            var agora = DateTimeOffset.UtcNow;
            await Mudar(contaId, item => { item.TrialIniciaEm = agora.AddDays(-40); item.TrialTerminaEm = agora.AddDays(-26); });
        }

        var resposta = await Ler(await dona.PostAsJsonAsync("/api/v1/assinatura/assinar", new { documento = CpfNovo(), nomeCobranca = "Assessoria", formaPagamento = forma }));
        var vencimento = DateOnly.Parse(resposta.GetProperty("vencimento").GetString()!);
        var assinaturaId = (await Assinatura(contaId)).AsaasSubscriptionId!;
        await Ler(await Avisar(Aviso("PAYMENT_CONFIRMED", assinaturaId, vencimento)));
        if (!noTeste)
        {
            await Deslocar(contaId, diasDesdeOPagamento);
        }

        return (dona, contaId, assinaturaId, AsaasDeTeste.PagamentoDe(assinaturaId));
    }

    /// <summary>Põe o pagamento e o vencimento das cobranças pagas da conta <paramref name="dias"/> dias atrás.</summary>
    private async Task Deslocar(Guid contaId, int dias)
    {
        await using var banco = Banco();
        foreach (var cobranca in await banco.CobrancasAssinatura.IgnoreQueryFilters().Where(item => item.ContaId == contaId && item.PagaEm != null).ToListAsync())
        {
            cobranca.PagaEm = DateTimeOffset.UtcNow.AddDays(-dias);
            cobranca.Vencimento = Hoje().AddDays(-dias);
        }

        await banco.SaveChangesAsync();
    }

    private static Task<HttpResponseMessage> Cancelar(HttpClient cliente, string? caso) =>
        caso is null
            ? cliente.PostAsync("/api/v1/assinatura/cancelar", null)
            : cliente.PostAsJsonAsync("/api/v1/assinatura/cancelar", new { caso });

    private async Task<List<CobrancaAssinatura>> Cobrancas(Guid contaId)
    {
        await using var banco = Banco();
        return await banco.CobrancasAssinatura.IgnoreQueryFilters().AsNoTracking().Where(item => item.ContaId == contaId).OrderBy(item => item.CriadaEm).ToListAsync();
    }

    private static string AvisoCobranca(string evento, string assinaturaId, string pagamentoId, DateOnly vencimento, string status) => JsonSerializer.Serialize(new
    {
        id = $"evt_{Guid.NewGuid():N}",
        @event = evento,
        payment = new
        {
            id = pagamentoId,
            subscription = assinaturaId,
            value = 179m,
            dueDate = vencimento.ToString("yyyy-MM-dd"),
            status,
            billingType = "PIX",
            invoiceUrl = $"https://sandbox.asaas.com/i/{assinaturaId}",
        },
    });

    private int EmailsDeEstorno() => _banco.Fabrica.Email.Mensagens.Count(item => item.Assunto == AssuntoEstorno);

    private async Task<HttpClient> EntrarAdmin()
    {
        var adminEmail = $"adm-{Guid.NewGuid():N}@aralu.test";
        const string senhaAdmin = "administrador-de-teste";
        var fabrica = new FabricaApi(_banco.Conexao, bootstrap: true, adminEmail: adminEmail, adminSenha: senhaAdmin);
        await using (var escopo = fabrica.Services.CreateAsyncScope())
        {
            await escopo.ServiceProvider.GetRequiredService<BootstrapAdministrador>().ExecutarAsync();
        }

        var cliente = _banco.Fabrica.CreateClient();
        var sessao = await Ler(await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email = adminEmail, senha = senhaAdmin }));
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.GetProperty("token").GetString());
        return cliente;
    }

    [Fact]
    public async Task Previa_mostra_o_caso_o_valor_e_as_datas_nos_limites_do_prazo()
    {
        await LimparAsaas();
        var (dona, contaId, _, pagamentoId) = await Contratada(diasDesdeOPagamento: 7);

        // 7 dias depois do pagamento ainda é prazo (vale até 23h59 de Brasília).
        var resposta = await dona.GetAsync("/api/v1/assinatura/cancelamento");
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        // A rota não devolve id de cobrança nem dado pessoal.
        Assert.DoesNotContain(pagamentoId, texto);
        Assert.DoesNotContain("pay_", texto);
        using var previa = JsonDocument.Parse(texto);
        var raiz = previa.RootElement;
        Assert.Equal("Estorno", raiz.GetProperty("caso").GetString());
        Assert.Equal(179m, raiz.GetProperty("valorEstorno").GetDecimal());
        Assert.Equal("Pix", raiz.GetProperty("formaPagamento").GetString());
        Assert.Equal(Hoje(), DateOnly.Parse(raiz.GetProperty("prazoEstornoAte").GetString()!));
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("acessoAte").ValueKind);
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("trialTerminaEm").ValueKind);
        var cobranca = Assert.Single(raiz.GetProperty("cobrancasEstorno").EnumerateArray());
        Assert.Equal("Mensal", cobranca.GetProperty("origem").GetString());
        Assert.Equal(179m, cobranca.GetProperty("valor").GetDecimal());

        // A prévia não muda nada.
        Assert.Empty(Asaas.Estornadas.Where(item => item == pagamentoId));
        Assert.Equal(SituacaoAssinatura.Ativa, (await Assinatura(contaId)).Situacao);

        // 8 dias depois: fora do prazo. Sem estorno, o acesso vai até o fim do período pago.
        await Deslocar(contaId, 8);
        var fora = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("SemEstorno", fora.GetProperty("caso").GetString());
        Assert.Equal(0m, fora.GetProperty("valorEstorno").GetDecimal());
        Assert.Equal(Hoje().AddDays(-1), DateOnly.Parse(fora.GetProperty("prazoEstornoAte").GetString()!));
        Assert.Equal((await Assinatura(contaId)).PagoAte, DateOnly.Parse(fora.GetProperty("acessoAte").GetString()!));
        Assert.Empty(fora.GetProperty("cobrancasEstorno").EnumerateArray());
    }

    [Fact]
    public async Task Cancelar_no_prazo_estorna_bloqueia_na_hora_audita_e_avisa_uma_vez()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 3, forma: "cartao");
        var email = $"estorno-{Guid.NewGuid():N}@aralu.test";
        await Ler(await dona.PostAsJsonAsync("/api/v1/equipe", new { nome = "Ana", email }));
        var membro = await AceitarEEntrar(email);
        var emails = EmailsDeEstorno();

        var resposta = await Ler(await Cancelar(dona, "Estorno"));

        Assert.Equal("Estorno", resposta.GetProperty("caso").GetString());
        Assert.Equal("Assinatura cancelada. Pedimos o estorno de R$ 179,00.", resposta.GetProperty("mensagem").GetString());
        Assert.Equal(179m, resposta.GetProperty("estorno").GetProperty("valor").GetDecimal());
        Assert.Equal("Concluido", resposta.GetProperty("estorno").GetProperty("situacao").GetString());
        Assert.Equal(JsonValueKind.Null, resposta.GetProperty("acessoAte").ValueKind);
        Assert.Contains(assinaturaId, Asaas.Canceladas);
        Assert.Single(Asaas.Estornadas, item => item == pagamentoId);

        // Bloqueada na hora, sem período pago nem próximo vencimento: Reativar não volta e assinar de novo é com pagamento.
        var assinatura = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Bloqueada, assinatura.Situacao);
        Assert.Null(assinatura.PagoAte);
        Assert.Null(assinatura.ProximoVencimento);
        Assert.Null(assinatura.AsaasSubscriptionId);
        Assert.NotNull(assinatura.CanceladaEm);
        Assert.Equal(pagamentoId, assinatura.CobrancaContratacaoId);
        Assert.Equal(HttpStatusCode.PaymentRequired, (await dona.GetAsync("/api/v1/eventos")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dona.PostAsync("/api/v1/assinatura/reativar", null)).StatusCode);

        // Donos e Membros leem que a conta foi cancelada com estorno (sem valor nem data).
        foreach (var cliente in new[] { dona, membro })
        {
            var situacao = await Ler(await cliente.GetAsync("/api/v1/assinatura"));
            Assert.Equal("Bloqueada", situacao.GetProperty("situacao").GetString());
            Assert.True(situacao.GetProperty("canceladaComEstorno").GetBoolean());
            Assert.False(situacao.GetProperty("assinada").GetBoolean());
        }

        var faturas = await Ler(await dona.GetAsync("/api/v1/assinatura/faturas"));
        Assert.Equal("Concluido", faturas[0].GetProperty("estorno").GetString());
        Assert.Equal("REFUNDED", faturas[0].GetProperty("status").GetString());

        // Cancelar de novo: não há mais assinatura ativa.
        var denovo = await Cancelar(dona, "Estorno");
        Assert.Equal(HttpStatusCode.BadRequest, denovo.StatusCode);
        Assert.Contains("Não há assinatura ativa para cancelar.", await denovo.Content.ReadAsStringAsync());
        Assert.Single(Asaas.Estornadas, item => item == pagamentoId);

        // E-mail "Estorno solicitado": uma vez.
        Assert.Equal(emails + 1, EmailsDeEstorno());

        // Auditoria no histórico do Admin e bloco "Estornos".
        var admin = await EntrarAdmin();
        var conta = await Ler(await admin.GetAsync($"/api/v1/admin/contas/{contaId}/assinatura"));
        var registro = conta.GetProperty("historico").EnumerateArray().Single(item => item.GetProperty("tipo").GetString() == "Estorno");
        Assert.Equal(179m, registro.GetProperty("valorNovo").GetDecimal());
        Assert.Equal("Arrependimento (CDC art. 49)", registro.GetProperty("motivo").GetString());
        Assert.Equal($"1 cobrança · prazo até {Hoje().AddDays(4):dd/MM/yyyy}", registro.GetProperty("detalhe").GetString());
        var estorno = Assert.Single(conta.GetProperty("estornos").EnumerateArray());
        Assert.Equal("Mensal", estorno.GetProperty("origem").GetString());
        Assert.Equal(179m, estorno.GetProperty("valor").GetDecimal());
        Assert.Equal("Concluido", estorno.GetProperty("situacao").GetString());
        Assert.Equal(pagamentoId, estorno.GetProperty("cobrancaAsaasId").GetString());
        Assert.Equal(0, estorno.GetProperty("tentativas").GetInt32());
        Assert.Equal(JsonValueKind.Null, estorno.GetProperty("erro").ValueKind);

        // Assinar de novo depois do estorno: cobra no dia, sem novo teste e sem novo estorno (uma vez por conta).
        var nova = await Ler(await dona.PostAsJsonAsync("/api/v1/assinatura/assinar", new { documento = CpfNovo(), nomeCobranca = "Assessoria", formaPagamento = "pix" }));
        Assert.Equal(Hoje(), DateOnly.Parse(nova.GetProperty("vencimento").GetString()!));
        var novaAssinatura = (await Assinatura(contaId)).AsaasSubscriptionId!;
        await Ler(await Avisar(Aviso("PAYMENT_CONFIRMED", novaAssinatura, Hoje())));
        var depois = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Ativa, depois.Situacao);
        Assert.Equal(pagamentoId, depois.CobrancaContratacaoId);
        var previa = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("SemEstorno", previa.GetProperty("caso").GetString());
        Assert.Equal(0m, previa.GetProperty("valorEstorno").GetDecimal());
        Assert.Equal(JsonValueKind.Null, previa.GetProperty("prazoEstornoAte").ValueKind);
        await Ler(await Cancelar(dona, "SemEstorno"));
        Assert.Single(Asaas.Estornadas, item => item == pagamentoId);
        Assert.DoesNotContain(AsaasDeTeste.PagamentoDe(novaAssinatura), Asaas.Estornadas);
        Assert.Equal(SituacaoAssinatura.Cancelada, (await Assinatura(contaId)).Situacao);
    }

    [Fact]
    public async Task Avisos_do_estorno_pedido_nao_mudam_a_conta_e_pagamento_atrasado_nao_ativa()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
        var emailsDePagamento = _banco.Fabrica.Email.Mensagens.Count(item => item.Assunto == "Pagamento confirmado na Aralu");
        await Ler(await Cancelar(dona, "Estorno"));
        var vencimento = Hoje().AddDays(-2);

        // O Asaas avisa o estorno (duas vezes): grava o registro da cobrança e a conta segue como está.
        var aviso = AvisoCobranca("PAYMENT_REFUNDED", assinaturaId, pagamentoId, vencimento, "REFUNDED");
        Assert.False((await Ler(await Avisar(aviso))).GetProperty("repetido").GetBoolean());
        Assert.True((await Ler(await Avisar(aviso))).GetProperty("repetido").GetBoolean());
        Assert.Equal(SituacaoAssinatura.Bloqueada, (await Assinatura(contaId)).Situacao);

        // Pagamento atrasado da cobrança estornada (o PAYMENT_RECEIVED do cartão chega dias depois): ignorado.
        await Ler(await Avisar(AvisoCobranca("PAYMENT_RECEIVED", assinaturaId, pagamentoId, vencimento, "RECEIVED")));
        await Ler(await Avisar(AvisoCobranca("PAYMENT_CONFIRMED", assinaturaId, pagamentoId, vencimento, "CONFIRMED")));
        var assinatura = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Bloqueada, assinatura.Situacao);
        Assert.Null(assinatura.PagoAte);
        Assert.Null(assinatura.ProximoVencimento);
        Assert.Equal(emailsDePagamento, _banco.Fabrica.Email.Mensagens.Count(item => item.Assunto == "Pagamento confirmado na Aralu"));
        var cobranca = Assert.Single(await Cobrancas(contaId));
        Assert.Equal("REFUNDED", cobranca.Status);
        Assert.NotNull(cobranca.EstornadaEm);
    }

    [Fact]
    public async Task Estorno_feito_fora_do_cancelamento_bloqueia_a_conta_como_antes()
    {
        await LimparAsaas();
        var (_, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 30);

        await Ler(await Avisar(AvisoCobranca("PAYMENT_REFUNDED", assinaturaId, pagamentoId, Hoje().AddDays(-30), "REFUNDED")));

        Assert.Equal(SituacaoAssinatura.Bloqueada, (await Assinatura(contaId)).Situacao);
    }

    [Fact]
    public async Task Cancelar_no_teste_com_a_1a_cobranca_paga_estorna_e_o_teste_segue_ate_o_fim()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 0, noTeste: true);
        var antes = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Ativa, antes.Situacao);
        var ultimoDia = Project.Domain.Comum.HorarioBrasil.Data(antes.TrialTerminaEm).AddDays(-1);

        var previa = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("TesteComEstorno", previa.GetProperty("caso").GetString());
        Assert.Equal(179m, previa.GetProperty("valorEstorno").GetDecimal());
        Assert.Equal(ultimoDia, DateOnly.Parse(previa.GetProperty("acessoAte").GetString()!));
        Assert.Equal(ultimoDia, DateOnly.Parse(previa.GetProperty("trialTerminaEm").GetString()!));
        // Pagou antes do vencimento (último dia do teste): o prazo conta do vencimento.
        Assert.Equal(ultimoDia.AddDays(7), DateOnly.Parse(previa.GetProperty("prazoEstornoAte").GetString()!));

        var resposta = await Ler(await Cancelar(dona, "TesteComEstorno"));

        Assert.Equal("Concluido", resposta.GetProperty("estorno").GetProperty("situacao").GetString());
        Assert.Single(Asaas.Estornadas, item => item == pagamentoId);
        var depois = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Trial, depois.Situacao);
        Assert.Null(depois.PagoAte);
        Assert.Null(depois.AsaasSubscriptionId);
        var situacao = await Ler(await dona.GetAsync("/api/v1/assinatura"));
        Assert.Equal("Trial", situacao.GetProperty("situacao").GetString());
        Assert.True(situacao.GetProperty("liberada").GetBoolean());
        Assert.True(situacao.GetProperty("canceladaComEstorno").GetBoolean());
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync("/api/v1/eventos")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dona.PostAsync("/api/v1/assinatura/reativar", null)).StatusCode);

        // O aviso de estorno não tira o teste.
        await Ler(await Avisar(AvisoCobranca("PAYMENT_REFUNDED", assinaturaId, pagamentoId, ultimoDia, "REFUNDED")));
        Assert.Equal(SituacaoAssinatura.Trial, (await Assinatura(contaId)).Situacao);

        // Assinar de novo ainda no teste: vence no fim do teste original, sem novo estorno.
        var nova = await Ler(await dona.PostAsJsonAsync("/api/v1/assinatura/assinar", new { documento = CpfNovo(), nomeCobranca = "Assessoria", formaPagamento = "pix" }));
        Assert.Equal(ultimoDia, DateOnly.Parse(nova.GetProperty("vencimento").GetString()!));
        var novaAssinatura = (await Assinatura(contaId)).AsaasSubscriptionId!;
        await Ler(await Avisar(Aviso("PAYMENT_CONFIRMED", novaAssinatura, ultimoDia)));
        Assert.Equal(pagamentoId, (await Assinatura(contaId)).CobrancaContratacaoId);
        var previaNova = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("SemEstorno", previaNova.GetProperty("caso").GetString());
        Assert.Equal(0m, previaNova.GetProperty("valorEstorno").GetDecimal());
        await Ler(await Cancelar(dona, "SemEstorno"));
        Assert.DoesNotContain(AsaasDeTeste.PagamentoDe(novaAssinatura), Asaas.Estornadas);
    }

    [Fact]
    public async Task Teste_cancelado_com_estorno_expira_no_fim_do_teste()
    {
        await LimparAsaas();
        var (dona, contaId, _, _) = await Contratada(diasDesdeOPagamento: 0, noTeste: true);
        await Ler(await Cancelar(dona, "TesteComEstorno"));

        await Mudar(contaId, item => item.TrialTerminaEm = DateTimeOffset.UtcNow.AddMinutes(-1));

        var situacao = await Ler(await dona.GetAsync("/api/v1/assinatura"));
        Assert.Equal("Expirada", situacao.GetProperty("situacao").GetString());
        Assert.False(situacao.GetProperty("liberada").GetBoolean());
        Assert.Equal(HttpStatusCode.PaymentRequired, (await dona.GetAsync("/api/v1/eventos")).StatusCode);
    }

    [Fact]
    public async Task Cancelar_no_teste_sem_pagamento_nao_chama_o_estorno()
    {
        await LimparAsaas();
        var (dona, contaId) = await EntrarDono();
        await Ler(await dona.PostAsJsonAsync("/api/v1/assinatura/assinar", new { documento = CpfNovo(), nomeCobranca = "Assessoria", formaPagamento = "pix" }));
        var emails = EmailsDeEstorno();
        var previa = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("TesteSemCobranca", previa.GetProperty("caso").GetString());
        Assert.Equal(0m, previa.GetProperty("valorEstorno").GetDecimal());

        var resposta = await Ler(await Cancelar(dona, "TesteSemCobranca"));

        Assert.Equal("TesteSemCobranca", resposta.GetProperty("caso").GetString());
        Assert.StartsWith("Assinatura cancelada. O teste segue até ", resposta.GetProperty("mensagem").GetString());
        Assert.Equal(JsonValueKind.Null, resposta.GetProperty("estorno").ValueKind);
        Assert.Equal(SituacaoAssinatura.Trial, (await Assinatura(contaId)).Situacao);
        Assert.Equal(emails, EmailsDeEstorno());
        Assert.All(await Cobrancas(contaId), item => Assert.Null(item.EstornoSolicitadoEm));
    }

    [Fact]
    public async Task Renovacao_mensal_nunca_tem_estorno_e_a_contratacao_fica_na_1a_cobranca()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 30);
        var renovacao = $"{pagamentoId}_renovacao";
        await Ler(await Avisar(AvisoCobranca("PAYMENT_CONFIRMED", assinaturaId, renovacao, Hoje(), "CONFIRMED")));

        // A 2ª cobrança acabou de ser paga, mas só a 1ª compra da conta dá direito ao estorno.
        var previa = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("SemEstorno", previa.GetProperty("caso").GetString());
        Assert.Equal(0m, previa.GetProperty("valorEstorno").GetDecimal());
        Assert.Equal(pagamentoId, (await Assinatura(contaId)).CobrancaContratacaoId);

        await Ler(await Cancelar(dona, "SemEstorno"));
        Assert.DoesNotContain(renovacao, Asaas.Estornadas);
        Assert.DoesNotContain(pagamentoId, Asaas.Estornadas);
        Assert.Equal(SituacaoAssinatura.Cancelada, (await Assinatura(contaId)).Situacao);
    }

    [Fact]
    public async Task Conta_anterior_a_migration_nao_tem_estorno_automatico_nem_vira_contratacao_na_renovacao()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 3);
        await Mudar(contaId, item => item.CobrancaContratacaoId = null);

        var previa = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("SemEstorno", previa.GetProperty("caso").GetString());

        // Uma cobrança paga depois não vira "a contratação": a conta já pagou antes.
        await Ler(await Avisar(AvisoCobranca("PAYMENT_CONFIRMED", assinaturaId, $"{pagamentoId}_renovacao", Hoje(), "CONFIRMED")));
        Assert.Null((await Assinatura(contaId)).CobrancaContratacaoId);
    }

    [Fact]
    public async Task Upgrade_pago_no_prazo_e_estornado_junto_e_fora_do_prazo_nao()
    {
        await LimparAsaas();
        var superior = await CriarPlano(299m);
        try
        {
            // Dentro do prazo: contratação e upgrade voltam, e o valor da prévia é a soma.
            var (dona, contaId, _, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
            var upgrade = await PagarUpgrade(dona, contaId, superior);
            var previa = await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"));
            Assert.Equal("Estorno", previa.GetProperty("caso").GetString());
            Assert.Equal(179m + upgrade.Valor, previa.GetProperty("valorEstorno").GetDecimal());
            Assert.Equal(["Mensal", "Upgrade"], previa.GetProperty("cobrancasEstorno").EnumerateArray().Select(item => item.GetProperty("origem").GetString()).ToArray());

            var resposta = await Ler(await Cancelar(dona, "Estorno"));

            Assert.Equal(179m + upgrade.Valor, resposta.GetProperty("estorno").GetProperty("valor").GetDecimal());
            Assert.Equal([pagamentoId, upgrade.CobrancaId], Asaas.Estornadas.Where(item => item == pagamentoId || item == upgrade.CobrancaId).ToArray());
            var cobrancas = await Cobrancas(contaId);
            Assert.All(cobrancas.Where(item => item.PagaEm != null), item => Assert.NotNull(item.EstornoSolicitadoEm));
            Assert.Equal(OrigemCobranca.Upgrade, cobrancas.Single(item => item.AsaasPaymentId == upgrade.CobrancaId).Origem);
            var admin = await EntrarAdmin();
            var estornos = (await Ler(await admin.GetAsync($"/api/v1/admin/contas/{contaId}/assinatura"))).GetProperty("estornos").EnumerateArray().ToList();
            Assert.Equal(["Mensal", "Upgrade"], estornos.Select(item => item.GetProperty("origem").GetString()).Order().ToArray());
            Assert.Contains("2 cobranças · prazo até ", (await Ler(await admin.GetAsync($"/api/v1/admin/contas/{contaId}/assinatura"))).GetProperty("historico").EnumerateArray().Single(item => item.GetProperty("tipo").GetString() == "Estorno").GetProperty("detalhe").GetString());

            // Fora do prazo da contratação: nem o upgrade é estornado, e a conta usa o plano novo até o fim do período pago.
            var (dona2, contaId2, _, pagamento2) = await Contratada(diasDesdeOPagamento: 10);
            var upgrade2 = await PagarUpgrade(dona2, contaId2, superior);
            var previa2 = await Ler(await dona2.GetAsync("/api/v1/assinatura/cancelamento"));
            Assert.Equal("SemEstorno", previa2.GetProperty("caso").GetString());
            Assert.Equal(0m, previa2.GetProperty("valorEstorno").GetDecimal());

            await Ler(await Cancelar(dona2, "SemEstorno"));

            Assert.DoesNotContain(pagamento2, Asaas.Estornadas);
            Assert.DoesNotContain(upgrade2.CobrancaId, Asaas.Estornadas);
            var cancelada = await Assinatura(contaId2);
            Assert.Equal(SituacaoAssinatura.Cancelada, cancelada.Situacao);
            Assert.Equal(superior, cancelada.PlanoId);
            Assert.NotNull(cancelada.PagoAte);
        }
        finally
        {
            await DesativarPlano(superior);
        }
    }

    private async Task<(string CobrancaId, decimal Valor)> PagarUpgrade(HttpClient dona, Guid contaId, Guid planoId)
    {
        await Ler(await dona.PostAsJsonAsync("/api/v1/assinatura/trocar-plano", new { planoId }));
        var assinatura = await Assinatura(contaId);
        var cobrancaId = assinatura.UpgradeCobrancaId!;
        var valor = Asaas.Avulsas[cobrancaId].Valor;
        await Ler(await Avisar(AvisoAvulsa("PAYMENT_RECEIVED", cobrancaId, valor, $"upgrade:{assinatura.Id}:{planoId}", Hoje())));
        Assert.Equal(planoId, (await Assinatura(contaId)).PlanoId);
        return (cobrancaId, valor);
    }

    [Fact]
    public async Task Asaas_falha_no_estorno_o_cancelamento_vale_o_job_tenta_de_novo_e_para_na_10a()
    {
        await LimparAsaas();
        try
        {
            var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
            Asaas.FalhasDeEstorno = 1;

            var resposta = await Ler(await Cancelar(dona, "Estorno"));

            // Falha só no estorno não é 502: o cancelamento vale, a conta fica bloqueada e a tela mostra "em processamento".
            Assert.Equal("Pendente", resposta.GetProperty("estorno").GetProperty("situacao").GetString());
            Assert.Equal("Assinatura cancelada. O estorno de R$ 179,00 está em andamento. Acompanhe em Faturas.", resposta.GetProperty("mensagem").GetString());
            Assert.Equal(SituacaoAssinatura.Bloqueada, (await Assinatura(contaId)).Situacao);
            var cobranca = Assert.Single(await Cobrancas(contaId));
            Assert.NotNull(cobranca.EstornoSolicitadoEm);
            Assert.Null(cobranca.EstornadaEm);
            Assert.Equal(1, cobranca.EstornoTentativas);
            Assert.Equal("Saldo insuficiente para o estorno.", cobranca.EstornoErro);
            Assert.DoesNotContain(pagamentoId, Asaas.Estornadas);
            Assert.Equal("Pendente", (await Ler(await dona.GetAsync("/api/v1/assinatura/faturas")))[0].GetProperty("estorno").GetString());

            // O job de hora em hora tenta de novo e, aceito, grava o resultado; na rodada seguinte não pede de novo.
            await using (var escopo = _banco.Fabrica.Services.CreateAsyncScope())
            {
                var servico = escopo.ServiceProvider.GetRequiredService<AssinaturaServico>();
                Assert.Equal(1, await servico.ReprocessarEstornosPendentesAsync(CancellationToken.None));
                Assert.Equal(0, await servico.ReprocessarEstornosPendentesAsync(CancellationToken.None));
            }

            Assert.Single(Asaas.Estornadas, item => item == pagamentoId);
            var feita = Assert.Single(await Cobrancas(contaId));
            Assert.NotNull(feita.EstornadaEm);
            Assert.Null(feita.EstornoErro);
            Assert.Equal("Concluido", (await Ler(await dona.GetAsync("/api/v1/assinatura/faturas")))[0].GetProperty("estorno").GetString());

            // Dez falhas: o job para, o Admin vê "não concluído" e o Dono segue vendo "em processamento".
            var (dona2, contaId2, assinaturaId2, pagamentoId2) = await Contratada(diasDesdeOPagamento: 2);
            Asaas.FalhasDeEstorno = 100;
            await Ler(await Cancelar(dona2, "Estorno"));
            await using (var escopo = _banco.Fabrica.Services.CreateAsyncScope())
            {
                var servico = escopo.ServiceProvider.GetRequiredService<AssinaturaServico>();
                for (var rodada = 0; rodada < 12; rodada++)
                {
                    await servico.ReprocessarEstornosPendentesAsync(CancellationToken.None);
                }
            }

            var parada = Assert.Single(await Cobrancas(contaId2));
            Assert.Equal(SituacaoEstorno.TentativasMaximas, parada.EstornoTentativas);
            // 1 do cancelamento + 9 do job = 10 chamadas; as rodadas extras não chamam o Asaas.
            Assert.Equal(100 - SituacaoEstorno.TentativasMaximas, Asaas.FalhasDeEstorno);
            var admin = await EntrarAdmin();
            var estorno = Assert.Single((await Ler(await admin.GetAsync($"/api/v1/admin/contas/{contaId2}/assinatura"))).GetProperty("estornos").EnumerateArray());
            Assert.Equal("NaoConcluido", estorno.GetProperty("situacao").GetString());
            Assert.Equal(pagamentoId2, estorno.GetProperty("cobrancaAsaasId").GetString());
            Assert.Equal("Saldo insuficiente para o estorno.", estorno.GetProperty("erro").GetString());
            Assert.Equal("Pendente", (await Ler(await dona2.GetAsync("/api/v1/assinatura/faturas")))[0].GetProperty("estorno").GetString());

            // O Admin estorna pelo painel do Asaas e o aviso fecha o registro.
            await Ler(await Avisar(AvisoCobranca("PAYMENT_REFUNDED", assinaturaId2, pagamentoId2, Hoje().AddDays(-2), "REFUNDED")));
            var fechado = Assert.Single((await Ler(await admin.GetAsync($"/api/v1/admin/contas/{contaId2}/assinatura"))).GetProperty("estornos").EnumerateArray());
            Assert.Equal("Concluido", fechado.GetProperty("situacao").GetString());
            Assert.Equal(SituacaoAssinatura.Bloqueada, (await Assinatura(contaId2)).Situacao);
            Assert.NotEqual(assinaturaId, assinaturaId2);
        }
        finally
        {
            await LimparAsaas();
        }
    }

    [Fact]
    public async Task Estorno_aceito_e_ainda_em_andamento_nao_e_pedido_de_novo_e_o_aviso_conclui()
    {
        await LimparAsaas();
        try
        {
            var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
            Asaas.StatusDoEstorno = "REFUND_IN_PROGRESS";

            var resposta = await Ler(await Cancelar(dona, "Estorno"));

            Assert.Equal("EmAndamento", resposta.GetProperty("estorno").GetProperty("situacao").GetString());
            Assert.Equal("Assinatura cancelada. Pedimos o estorno de R$ 179,00.", resposta.GetProperty("mensagem").GetString());
            var faturas = await Ler(await dona.GetAsync("/api/v1/assinatura/faturas"));
            Assert.Equal("EmAndamento", faturas[0].GetProperty("estorno").GetString());
            Assert.Equal("REFUND_IN_PROGRESS", faturas[0].GetProperty("status").GetString());
            await using (var escopo = _banco.Fabrica.Services.CreateAsyncScope())
            {
                Assert.Equal(0, await escopo.ServiceProvider.GetRequiredService<AssinaturaServico>().ReprocessarEstornosPendentesAsync(CancellationToken.None));
            }

            // Aviso atrasado de pagamento não volta a cobrança para "paga" no meio do estorno.
            await Ler(await Avisar(AvisoCobranca("PAYMENT_RECEIVED", assinaturaId, pagamentoId, Hoje().AddDays(-2), "RECEIVED")));
            Assert.Equal("REFUND_IN_PROGRESS", Assert.Single(await Cobrancas(contaId)).Status);

            await Ler(await Avisar(AvisoCobranca("PAYMENT_REFUNDED", assinaturaId, pagamentoId, Hoje().AddDays(-2), "REFUNDED")));
            var fim = Assert.Single(await Cobrancas(contaId));
            Assert.Equal("REFUNDED", fim.Status);
            Assert.NotNull(fim.EstornadaEm);
            Assert.Single(Asaas.Estornadas, item => item == pagamentoId);
            Assert.Equal("Concluido", (await Ler(await dona.GetAsync("/api/v1/assinatura/faturas")))[0].GetProperty("estorno").GetString());
        }
        finally
        {
            await LimparAsaas();
        }
    }

    [Fact]
    public async Task Estorno_negado_pelo_asaas_volta_a_cobranca_para_nova_tentativa()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
        Asaas.StatusDoEstorno = "REFUND_IN_PROGRESS";
        await Ler(await Cancelar(dona, "Estorno"));
        Asaas.StatusDoEstorno = "REFUNDED";
        Asaas.StatusPorCobranca.TryRemove(pagamentoId, out _);

        await Ler(await Avisar(AvisoCobranca("PAYMENT_REFUND_DENIED", assinaturaId, pagamentoId, Hoje().AddDays(-2), "CONFIRMED")));

        var cobranca = Assert.Single(await Cobrancas(contaId));
        Assert.Equal("CONFIRMED", cobranca.Status);
        Assert.Equal(1, cobranca.EstornoTentativas);
        Assert.Equal("O Asaas negou o estorno.", cobranca.EstornoErro);
        await using (var escopo = _banco.Fabrica.Services.CreateAsyncScope())
        {
            Assert.Equal(1, await escopo.ServiceProvider.GetRequiredService<AssinaturaServico>().ReprocessarEstornosPendentesAsync(CancellationToken.None));
        }

        Assert.NotNull(Assert.Single(await Cobrancas(contaId)).EstornadaEm);
    }

    [Fact]
    public async Task Dois_cancelamentos_ao_mesmo_tempo_geram_um_unico_estorno()
    {
        await LimparAsaas();
        try
        {
            var (dona, contaId, _, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
            var chegaram = 0;
            var liberar = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            Asaas.AoCancelar = async () =>
            {
                if (Interlocked.Increment(ref chegaram) >= 2)
                {
                    liberar.TrySetResult();
                }

                await liberar.Task.WaitAsync(TimeSpan.FromSeconds(20));
            };

            var respostas = await Task.WhenAll(Cancelar(dona, "Estorno"), Cancelar(dona, "Estorno"));

            Assert.Equal([HttpStatusCode.OK, HttpStatusCode.BadRequest], respostas.Select(item => item.StatusCode).Order().ToArray());
            Assert.Single(Asaas.Estornadas, item => item == pagamentoId);
            var perdedora = respostas.Single(item => item.StatusCode == HttpStatusCode.BadRequest);
            Assert.Contains("Não há assinatura ativa para cancelar.", await perdedora.Content.ReadAsStringAsync());
            Assert.Equal(SituacaoAssinatura.Bloqueada, (await Assinatura(contaId)).Situacao);
        }
        finally
        {
            await LimparAsaas();
        }
    }

    [Fact]
    public async Task Caso_que_mudou_entre_a_previa_e_a_confirmacao_responde_409_sem_fazer_nada()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 7);
        Assert.Equal("Estorno", (await Ler(await dona.GetAsync("/api/v1/assinatura/cancelamento"))).GetProperty("caso").GetString());

        // O prazo acabou à meia-noite.
        await Deslocar(contaId, 8);
        var resposta = await Cancelar(dona, "Estorno");

        Assert.Equal(HttpStatusCode.Conflict, resposta.StatusCode);
        using var corpo = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        Assert.Equal("cancelamento_mudou", corpo.RootElement.GetProperty("code").GetString());
        Assert.Equal("SemEstorno", corpo.RootElement.GetProperty("caso").GetString());
        Assert.Equal(0m, corpo.RootElement.GetProperty("valorEstorno").GetDecimal());
        var assinatura = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Ativa, assinatura.Situacao);
        Assert.Equal(assinaturaId, assinatura.AsaasSubscriptionId);
        Assert.DoesNotContain(assinaturaId, Asaas.Canceladas);
        Assert.DoesNotContain(pagamentoId, Asaas.Estornadas);
        Assert.All(await Cobrancas(contaId), item => Assert.Null(item.EstornoSolicitadoEm));
    }

    [Fact]
    public async Task Cancelar_sem_caso_ou_com_caso_desconhecido_e_recusado()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, _) = await Contratada(diasDesdeOPagamento: 2);

        Assert.Equal(HttpStatusCode.BadRequest, (await Cancelar(dona, null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dona.PostAsJsonAsync("/api/v1/assinatura/cancelar", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Cancelar(dona, "Qualquer")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Cancelar(dona, "9")).StatusCode);

        Assert.Equal(SituacaoAssinatura.Ativa, (await Assinatura(contaId)).Situacao);
        Assert.DoesNotContain(assinaturaId, Asaas.Canceladas);
    }

    // Card #123: Asaas fora do ar (sem resposta HTTP) ou em timeout também é 502, não 500.
    [Theory]
    [InlineData("recusa")]
    [InlineData("fora-do-ar")]
    [InlineData("timeout")]
    public async Task Asaas_recusa_desativar_a_recorrencia_responde_502_e_nada_muda_nem_se_pede_estorno(string falha)
    {
        await LimparAsaas();
        try
        {
            var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
            Asaas.AoCancelar = () => throw (falha switch
            {
                "fora-do-ar" => (Exception)new HttpRequestException("Connection refused"),
                "timeout" => new TaskCanceledException("The request was canceled due to the configured HttpClient.Timeout"),
                _ => new ErroAsaas("Asaas fora do ar."),
            });

            var resposta = await Cancelar(dona, "Estorno");

            Assert.Equal(HttpStatusCode.BadGateway, resposta.StatusCode);
            var assinatura = await Assinatura(contaId);
            Assert.Equal(SituacaoAssinatura.Ativa, assinatura.Situacao);
            Assert.Equal(assinaturaId, assinatura.AsaasSubscriptionId);
            Assert.NotNull(assinatura.PagoAte);
            Assert.DoesNotContain(pagamentoId, Asaas.Estornadas);
            Assert.All(await Cobrancas(contaId), item => Assert.Null(item.EstornoSolicitadoEm));
            await using var banco = Banco();
            Assert.DoesNotContain(await banco.AlteracoesAssinatura.IgnoreQueryFilters().Where(item => item.ContaId == contaId).ToListAsync(), item => item.Tipo == "Estorno");
        }
        finally
        {
            await LimparAsaas();
        }
    }

    [Fact]
    public async Task Membro_e_admin_recebem_403_e_o_dono_de_outra_conta_so_toca_a_propria()
    {
        await LimparAsaas();
        var (dona, contaId, assinaturaId, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
        var email = $"estorno-{Guid.NewGuid():N}@aralu.test";
        await Ler(await dona.PostAsJsonAsync("/api/v1/equipe", new { nome = "Bia", email }));
        var membro = await AceitarEEntrar(email);
        var admin = await EntrarAdmin();

        // Membro lê a situação, mas não vê a prévia nem cancela.
        Assert.Equal(HttpStatusCode.OK, (await membro.GetAsync("/api/v1/assinatura")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await membro.GetAsync("/api/v1/assinatura/cancelamento")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Cancelar(membro, "Estorno")).StatusCode);
        // Admin só usa a rota de Admin.
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.GetAsync("/api/v1/assinatura/cancelamento")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Cancelar(admin, "Estorno")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/v1/admin/contas/{contaId}/assinatura")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await dona.GetAsync($"/api/v1/admin/contas/{contaId}/assinatura")).StatusCode);
        // Sem token.
        Assert.Equal(HttpStatusCode.Unauthorized, (await _banco.Fabrica.CreateClient().GetAsync("/api/v1/assinatura/cancelamento")).StatusCode);
        Assert.Equal(SituacaoAssinatura.Ativa, (await Assinatura(contaId)).Situacao);

        // Dono de outra conta: a rota não recebe id, então cancela só a conta dele (aqui, sem assinatura: 400), e a conta A não muda.
        var (outro, outraContaId) = await EntrarDono();
        Assert.Equal(HttpStatusCode.BadRequest, (await outro.GetAsync("/api/v1/assinatura/cancelamento")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Cancelar(outro, "Estorno")).StatusCode);
        await Ler(await outro.PostAsJsonAsync("/api/v1/assinatura/assinar", new { documento = CpfNovo(), nomeCobranca = "Outra", formaPagamento = "pix" }));
        var previaOutro = await Ler(await outro.GetAsync("/api/v1/assinatura/cancelamento"));
        Assert.Equal("TesteSemCobranca", previaOutro.GetProperty("caso").GetString());
        Assert.Equal(0m, previaOutro.GetProperty("valorEstorno").GetDecimal());
        Assert.Equal(HttpStatusCode.Conflict, (await Cancelar(outro, "Estorno")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Cancelar(outro, "TesteSemCobranca")).StatusCode);

        var contaA = await Assinatura(contaId);
        Assert.Equal(SituacaoAssinatura.Ativa, contaA.Situacao);
        Assert.Equal(assinaturaId, contaA.AsaasSubscriptionId);
        Assert.DoesNotContain(pagamentoId, Asaas.Estornadas);
        Assert.All(await Cobrancas(contaId), item => Assert.Null(item.EstornoSolicitadoEm));
        Assert.All(await Cobrancas(outraContaId), item => Assert.Null(item.EstornoSolicitadoEm));
    }

    [Fact]
    public async Task Estorno_nao_deixa_nome_email_ou_documento_no_log()
    {
        await LimparAsaas();
        try
        {
            var (dona, contaId, _, pagamentoId) = await Contratada(diasDesdeOPagamento: 2);
            Asaas.FalhasDeEstorno = 1;
            var antes = _banco.Fabrica.Logs.Entradas.Count;

            await Ler(await Cancelar(dona, "Estorno"));

            var novas = _banco.Fabrica.Logs.Entradas.Skip(antes).ToList();
            // A falha do estorno é registrada só com ids técnicos: a conta, a cobrança no Asaas, a tentativa e a mensagem do Asaas.
            var falha = Assert.Single(novas, item => item.Mensagem.Contains(pagamentoId, StringComparison.Ordinal));
            Assert.Contains(contaId.ToString(), falha.Mensagem);
            Assert.Contains("tentativa 1", falha.Mensagem);
            Assert.All(novas, item =>
            {
                Assert.DoesNotContain("Assessoria", item.Mensagem);
                Assert.DoesNotContain("@aralu.test", item.Mensagem);
            });
        }
        finally
        {
            await LimparAsaas();
        }
    }
}
