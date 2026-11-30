using Project.Application.Negocio;
using Project.Domain.Comum;
using Project.Domain.Tarefas;

namespace Project.Tests.Negocio;

/// <summary>SPEC-074 (card #84): regra única dos períodos Hoje, Próximos 7 dias e Atrasadas.</summary>
public class RegrasPeriodoTarefaTests
{
    private static readonly DateOnly Hoje = new(2026, 11, 28);

    private static PeriodoTarefa[] Periodos(SituacaoTarefa situacao, DateOnly? prazo) =>
        Enum.GetValues<PeriodoTarefa>().Where(periodo => RegrasPeriodoTarefa.Pertence(situacao, prazo, periodo, Hoje)).ToArray();

    [Fact]
    public void Prazos_nas_bordas_caem_em_um_periodo_so_entre_atrasadas_e_os_outros()
    {
        // Critério 1: ontem, hoje, hoje + 7 (último dia incluído) e hoje + 8.
        Assert.Equal([PeriodoTarefa.Atrasadas], Periodos(SituacaoTarefa.Pendente, Hoje.AddDays(-1)));
        Assert.Equal([PeriodoTarefa.Hoje, PeriodoTarefa.ProximosSeteDias], Periodos(SituacaoTarefa.Pendente, Hoje));
        Assert.Equal([PeriodoTarefa.ProximosSeteDias], Periodos(SituacaoTarefa.Pendente, Hoje.AddDays(1)));
        Assert.Equal([PeriodoTarefa.ProximosSeteDias], Periodos(SituacaoTarefa.EmAndamento, Hoje.AddDays(7)));
        Assert.Equal(new DateOnly(2026, 12, 5), RegrasPeriodoTarefa.FimDaJanela(Hoje));
        Assert.Empty(Periodos(SituacaoTarefa.Pendente, Hoje.AddDays(8)));
    }

    [Fact]
    public void Atrasada_marcada_a_mao_conta_so_em_atrasadas_com_qualquer_prazo()
    {
        Assert.Equal([PeriodoTarefa.Atrasadas], Periodos(SituacaoTarefa.Atrasada, Hoje.AddDays(3)));
        Assert.Equal([PeriodoTarefa.Atrasadas], Periodos(SituacaoTarefa.Atrasada, Hoje));
        Assert.Equal([PeriodoTarefa.Atrasadas], Periodos(SituacaoTarefa.Atrasada, null));
    }

    [Fact]
    public void Concluida_e_sem_prazo_nao_entram_em_periodo_nenhum()
    {
        Assert.Empty(Periodos(SituacaoTarefa.Concluida, Hoje));
        Assert.Empty(Periodos(SituacaoTarefa.Concluida, Hoje.AddDays(-5)));
        Assert.Empty(Periodos(SituacaoTarefa.Concluida, Hoje.AddDays(2)));
        Assert.Empty(Periodos(SituacaoTarefa.Pendente, null));
    }

    [Fact]
    public void Virada_do_dia_vale_a_data_de_brasilia_e_nao_a_utc()
    {
        // Critério 4: 22h30 de 28/11 em Brasília são 01h30 UTC de 29/11.
        var agora = new DateTimeOffset(2026, 11, 29, 1, 30, 0, TimeSpan.Zero);
        var hoje = HorarioBrasil.Data(agora);

        Assert.Equal(new DateOnly(2026, 11, 28), hoje);
        Assert.True(RegrasPeriodoTarefa.Pertence(SituacaoTarefa.Pendente, new DateOnly(2026, 11, 28), PeriodoTarefa.Hoje, hoje));
        Assert.False(RegrasPeriodoTarefa.Pertence(SituacaoTarefa.Pendente, new DateOnly(2026, 11, 28), PeriodoTarefa.Atrasadas, hoje));
        Assert.True(RegrasPeriodoTarefa.Pertence(SituacaoTarefa.Pendente, new DateOnly(2026, 11, 27), PeriodoTarefa.Atrasadas, hoje));
        Assert.True(RegrasPeriodoTarefa.Pertence(SituacaoTarefa.Pendente, new DateOnly(2026, 12, 5), PeriodoTarefa.ProximosSeteDias, hoje));
        Assert.False(RegrasPeriodoTarefa.Pertence(SituacaoTarefa.Pendente, new DateOnly(2026, 12, 6), PeriodoTarefa.ProximosSeteDias, hoje));
    }

    [Fact]
    public void Filtro_da_consulta_e_a_mesma_regra_da_funcao()
    {
        // O filtro vai para o banco; a Hoje conta em memória. Os dois não podem divergir.
        var prazos = Enumerable.Range(-3, 14).Select(dias => (DateOnly?)Hoje.AddDays(dias)).Append(null);
        foreach (var periodo in Enum.GetValues<PeriodoTarefa>())
        {
            var filtro = RegrasPeriodoTarefa.Filtro(periodo, Hoje).Compile();
            foreach (var situacao in Enum.GetValues<SituacaoTarefa>())
            {
                foreach (var prazo in prazos)
                {
                    var tarefa = new Tarefa { Situacao = situacao, Prazo = prazo };
                    Assert.True(
                        filtro(tarefa) == RegrasPeriodoTarefa.Pertence(situacao, prazo, periodo, Hoje),
                        $"{periodo} {situacao} {prazo}");
                }
            }
        }
    }

    [Fact]
    public void Cartoes_da_hoje_usam_a_mesma_regra()
    {
        var evento = Guid.NewGuid();
        var marcadaAtrasadaNoFuturo = new TarefaHojeDado(evento, Hoje.AddDays(3), SituacaoTarefa.Atrasada);

        Assert.True(HojeRegras.Atrasada(marcadaAtrasadaNoFuturo, Hoje));
        Assert.False(HojeRegras.PedeHoje(new TarefaHojeDado(evento, Hoje, SituacaoTarefa.Atrasada), Hoje));
        Assert.False(HojeRegras.NosProximosSeteDias(marcadaAtrasadaNoFuturo, Hoje));
        Assert.True(HojeRegras.NosProximosSeteDias(new TarefaHojeDado(evento, Hoje.AddDays(7), SituacaoTarefa.Pendente), Hoje));
        Assert.False(HojeRegras.NosProximosSeteDias(new TarefaHojeDado(evento, Hoje.AddDays(8), SituacaoTarefa.Pendente), Hoje));
        Assert.True(HojeRegras.NosProximosSeteDias(new TarefaHojeDado(evento, Hoje, SituacaoTarefa.Pendente), Hoje));
    }

    [Theory]
    [InlineData("hoje", PeriodoTarefa.Hoje)]
    [InlineData("HOJE", PeriodoTarefa.Hoje)]
    [InlineData("7-dias", PeriodoTarefa.ProximosSeteDias)]
    [InlineData("7-DIAS", PeriodoTarefa.ProximosSeteDias)]
    [InlineData("Atrasadas", PeriodoTarefa.Atrasadas)]
    public void Valor_da_query_vale_sem_diferenciar_maiusculas(string valor, PeriodoTarefa esperado) =>
        Assert.Equal(esperado, RegrasPeriodoTarefa.Ler(valor));

    [Theory]
    [InlineData("semana")]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData("7dias")]
    [InlineData("atrasada")]
    [InlineData(null)]
    public void Valor_desconhecido_nao_e_um_periodo(string? valor) =>
        Assert.Null(RegrasPeriodoTarefa.Ler(valor));
}
