using Project.Domain.Assinaturas;

namespace Project.Tests.Assinaturas;

/// <summary>SPEC-070 §5.1 a §5.3: o prazo de arrependimento, os casos do cancelamento e a situação do estorno.</summary>
public class PrazoArrependimentoTests
{
    // Brasília é UTC−3: 02:59 UTC do dia 18 ainda é 23:59 do dia 17.
    private static DateTimeOffset Utc(int dia, int hora, int minuto = 0) => new(2026, 12, dia, hora, minuto, 0, TimeSpan.Zero);

    private static readonly DateOnly Dez10 = new(2026, 12, 10);

    [Fact]
    public void Prazo_comeca_no_pagamento_quando_paga_depois_do_vencimento()
    {
        // Assinou depois do teste em 05/12 e pagou em 06/12: prazo até 13/12.
        var vencimento = new DateOnly(2026, 12, 5);
        var pagaEm = Utc(6, 15);

        Assert.Equal(new DateOnly(2026, 12, 6), PrazoArrependimento.Inicio(pagaEm, vencimento));
        Assert.Equal(new DateOnly(2026, 12, 13), PrazoArrependimento.Fim(pagaEm, vencimento));
    }

    [Fact]
    public void Prazo_nunca_comeca_antes_do_vencimento_se_pagou_antes()
    {
        // Pagou no 2º dia do teste (vencimento no 14º): o prazo vai até o 21º dia.
        var vencimento = Dez10;
        var pagaEm = Utc(1, 15);

        Assert.Equal(Dez10, PrazoArrependimento.Inicio(pagaEm, vencimento));
        Assert.Equal(new DateOnly(2026, 12, 17), PrazoArrependimento.Fim(pagaEm, vencimento));
        Assert.True(PrazoArrependimento.Dentro(pagaEm, vencimento, Utc(9, 12)));
        Assert.True(PrazoArrependimento.Dentro(pagaEm, vencimento, Utc(17, 12)));
        Assert.False(PrazoArrependimento.Dentro(pagaEm, vencimento, Utc(18, 12)));
    }

    [Fact]
    public void Ultimo_dia_vale_ate_23h59_de_Brasilia()
    {
        // Vence e paga em 10/12: cancelou até 17/12 tem estorno; em 18/12 não.
        var pagaEm = Utc(10, 15);

        Assert.True(PrazoArrependimento.Dentro(pagaEm, Dez10, Utc(18, 2, 59)));
        Assert.False(PrazoArrependimento.Dentro(pagaEm, Dez10, Utc(18, 3, 0)));
    }

    [Fact]
    public void Pagamento_perto_da_meia_noite_conta_pela_data_de_Brasilia()
    {
        // 11/12 às 02:30 UTC é 10/12 às 23:30 em Brasília: o prazo começa no dia 10, não no dia 11.
        var pagaEm = Utc(11, 2, 30);

        Assert.Equal(Dez10, PrazoArrependimento.Inicio(pagaEm, new DateOnly(2026, 12, 1)));
        Assert.True(PrazoArrependimento.Dentro(pagaEm, new DateOnly(2026, 12, 1), Utc(18, 2, 59)));
        Assert.False(PrazoArrependimento.Dentro(pagaEm, new DateOnly(2026, 12, 1), Utc(18, 3, 0)));

        // Pago às 03:00 UTC de 11/12 já é 11/12 em Brasília.
        Assert.Equal(new DateOnly(2026, 12, 11), PrazoArrependimento.Inicio(Utc(11, 3, 0), new DateOnly(2026, 12, 1)));
    }

    [Fact]
    public void Vencimento_no_dia_seguinte_ao_pagamento_empurra_o_prazo()
    {
        Assert.Equal(new DateOnly(2026, 12, 18), PrazoArrependimento.Fim(Utc(10, 15), new DateOnly(2026, 12, 11)));
    }

    [Theory]
    [InlineData(SituacaoAssinatura.EmAtraso, true, CasoCancelamento.EmAtraso)]
    [InlineData(SituacaoAssinatura.EmAtraso, false, CasoCancelamento.EmAtraso)]
    [InlineData(SituacaoAssinatura.Ativa, false, CasoCancelamento.SemEstorno)]
    [InlineData(SituacaoAssinatura.Trial, false, CasoCancelamento.TesteSemCobranca)]
    [InlineData(SituacaoAssinatura.Bloqueada, false, CasoCancelamento.SemEstorno)]
    public void Caso_sem_estorno_disponivel(SituacaoAssinatura situacao, bool estornoDisponivel, CasoCancelamento esperado)
    {
        var assinatura = new Assinatura { Situacao = situacao, TrialTerminaEm = Utc(20, 3) };

        Assert.Equal(esperado, PrazoArrependimento.Caso(assinatura, Utc(5, 12), estornoDisponivel));
    }

    [Fact]
    public void Caso_com_estorno_no_teste_mantem_o_teste_e_fora_dele_bloqueia()
    {
        var assinatura = new Assinatura { Situacao = SituacaoAssinatura.Ativa, TrialTerminaEm = Utc(10, 3) };

        Assert.Equal(CasoCancelamento.TesteComEstorno, PrazoArrependimento.Caso(assinatura, Utc(5, 12), estornoDisponivel: true));
        Assert.Equal(CasoCancelamento.TesteComEstorno, PrazoArrependimento.Caso(assinatura, Utc(10, 2, 59), estornoDisponivel: true));
        Assert.Equal(CasoCancelamento.Estorno, PrazoArrependimento.Caso(assinatura, Utc(10, 3), estornoDisponivel: true));
        Assert.Equal(CasoCancelamento.Estorno, PrazoArrependimento.Caso(assinatura, Utc(14, 12), estornoDisponivel: true));
    }

    [Fact]
    public void Situacao_do_estorno_sai_da_cobranca()
    {
        var cobranca = new CobrancaAssinatura { Status = "CONFIRMED" };
        Assert.Null(SituacaoEstorno.De(cobranca));

        cobranca.EstornoSolicitadoEm = Utc(10, 12);
        Assert.Equal(SituacaoEstorno.Pendente, SituacaoEstorno.De(cobranca));

        cobranca.EstornoTentativas = 9;
        Assert.Equal(SituacaoEstorno.Pendente, SituacaoEstorno.De(cobranca));

        cobranca.EstornoTentativas = SituacaoEstorno.TentativasMaximas;
        Assert.Equal(SituacaoEstorno.NaoConcluido, SituacaoEstorno.De(cobranca));

        cobranca.Status = "REFUND_IN_PROGRESS";
        Assert.Equal(SituacaoEstorno.EmAndamento, SituacaoEstorno.De(cobranca));

        cobranca.Status = "REFUNDED";
        Assert.Equal(SituacaoEstorno.Concluido, SituacaoEstorno.De(cobranca));

        // O aviso do Asaas fecha o registro mesmo depois das 10 tentativas.
        cobranca.Status = "CONFIRMED";
        cobranca.EstornadaEm = Utc(11, 12);
        Assert.Equal(SituacaoEstorno.Concluido, SituacaoEstorno.De(cobranca));
    }
}
