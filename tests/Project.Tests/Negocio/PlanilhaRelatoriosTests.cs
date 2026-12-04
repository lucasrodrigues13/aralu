using ClosedXML.Excel;
using Project.Application.Negocio;
using Project.Domain.Tarefas;
using Project.Infrastructure.Planilhas;

namespace Project.Tests.Negocio;

public class PlanilhaRelatoriosTests
{
    private static readonly DateOnly Emitido = new(2026, 12, 3);
    private readonly PlanilhaRelatoriosExcel _planilha = new();

    private static TarefaDoRelatorio Tarefa(
        string titulo,
        SituacaoTarefa situacao = SituacaoTarefa.Pendente,
        bool atrasada = false,
        DateOnly? prazo = null,
        DateTimeOffset? concluidaEm = null) =>
        new(Guid.NewGuid(), Guid.NewGuid(), "Ana & Bia", titulo, null, prazo, situacao, atrasada, PrioridadeTarefa.Media, null,
            ["Lucas"], 1, 3, concluidaEm);

    private static RelatorioTarefas Relatorio(params TarefaDoRelatorio[] todas) => new(
        "Assessoria Aralu",
        new EventoDoRelatorio(Guid.NewGuid(), "Ana & Bia", null, null, null),
        PublicoRelatorio.Interno,
        new DateOnly(2026, 12, 1),
        new DateOnly(2026, 12, 7),
        null,
        Emitido,
        new ResumoRelatorioTarefas(todas.Length, 0, 0, 0, 0, 0),
        [], [], [], [],
        todas,
        []);

    private static XLWorkbook Abrir(byte[] conteudo) => new(new MemoryStream(conteudo));

    [Fact]
    public void Tarefas_tem_titulo_cabecalho_petroleo_e_dados_tipados()
    {
        using var livro = Abrir(_planilha.Tarefas(Relatorio(
            Tarefa("Fechar buffet", prazo: new DateOnly(2026, 12, 5)),
            Tarefa("Escolher local", SituacaoTarefa.Concluida, concluidaEm: new DateTimeOffset(2026, 12, 2, 1, 30, 0, TimeSpan.Zero)))));
        var aba = livro.Worksheet("Tarefas");

        Assert.Equal("Relatório de tarefas · Ana & Bia", aba.Cell(1, 1).GetString());
        Assert.Equal(
            "Emitido em 03/12/2026 · período de 01/12/2026 a 07/12/2026 · visão interna · Assessoria Aralu",
            aba.Cell(2, 1).GetString());
        Assert.Equal("Evento", aba.Cell(EstiloPlanilhaAralu.LinhaCabecalho, 1).GetString());
        Assert.Equal(EstiloPlanilhaAralu.Petroleo, aba.Cell(EstiloPlanilhaAralu.LinhaCabecalho, 1).Style.Fill.BackgroundColor);
        Assert.Equal(new DateTime(2026, 12, 5), aba.Cell(5, 4).GetDateTime());
        Assert.Equal("1/3", aba.Cell(5, 7).GetString());
        // Concluída às 22h30 de Brasília do dia 1º.
        Assert.Equal(new DateTime(2026, 12, 1), aba.Cell(6, 9).GetDateTime());
        Assert.Equal(EstiloPlanilhaAralu.Creme, aba.Cell(6, 1).Style.Fill.BackgroundColor);
        Assert.Equal("Total · 2 tarefas", aba.Cell(7, 1).GetString());
        Assert.Equal("1 concluída · 0 em atraso · 1 aberta", aba.Cell(7, 2).GetString());
        Assert.Equal(EstiloPlanilhaAralu.LinhaCabecalho, aba.SheetView.SplitRow);
        Assert.NotNull(aba.AutoFilter.Range);
    }

    [Fact]
    public void Situacao_vem_com_a_palavra_e_a_cor_do_estado()
    {
        using var livro = Abrir(_planilha.Tarefas(Relatorio(
            Tarefa("A", SituacaoTarefa.Concluida),
            Tarefa("B", SituacaoTarefa.Pendente, atrasada: true),
            Tarefa("C", SituacaoTarefa.EmAndamento),
            Tarefa("D"))));
        var aba = livro.Worksheet("Tarefas");

        Assert.Equal(["Concluída", "Em atraso", "Em andamento", "Pendente"], Enumerable.Range(5, 4).Select(linha => aba.Cell(linha, 3).GetString()));
        Assert.Equal(XLColor.FromHtml("#ECF9EF"), aba.Cell(5, 3).Style.Fill.BackgroundColor);
        Assert.Equal(XLColor.FromHtml("#FFF0EE"), aba.Cell(6, 3).Style.Fill.BackgroundColor);
        Assert.Equal(XLColor.FromHtml("#8E1818"), aba.Cell(6, 3).Style.Font.FontColor);
    }

    [Fact]
    public void Tarefas_sem_linhas_avisa_e_mantem_o_total()
    {
        using var livro = Abrir(_planilha.Tarefas(Relatorio()));
        var aba = livro.Worksheet("Tarefas");

        Assert.Equal("Nenhuma tarefa no período.", aba.Cell(5, 1).GetString());
        Assert.Equal("Total · 0 tarefas", aba.Cell(6, 1).GetString());
    }

    [Fact]
    public void Funil_tem_uma_aba_por_relatorio_com_total_e_data_prevista_como_data()
    {
        var catalogo = new CatalogoRelatoriosFunil(
            [new("Fechados", 2, 9000m), new("Perdidos", 1, 3000m)],
            [new("Instagram", 3, 12000m)],
            [],
            [],
            [new("SP", "São Paulo", 2, 5000m)],
            [],
            [new("2027-03-10", 1, 4000m)],
            [],
            new RelatorioRsvpFunil(10, 4, 2, 1, 1, 25m, 0));

        using var livro = Abrir(_planilha.Funil(catalogo, new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31), Emitido));

        Assert.Equal(
            ["Fechados x perdidos", "Por fonte", "Por serviço", "Por estágio", "Por região", "Por responsável", "Por data prevista", "Por motivo de descarte", "RSVP"],
            livro.Worksheets.Select(aba => aba.Name));
        var fechados = livro.Worksheet("Fechados x perdidos");
        Assert.Equal("Total", fechados.Cell(7, 1).GetString());
        Assert.Equal(3, fechados.Cell(7, 2).GetDouble());
        Assert.Equal(12000, fechados.Cell(7, 3).GetDouble());
        Assert.Equal(EstiloPlanilhaAralu.FormatoReal, fechados.Cell(5, 3).Style.NumberFormat.Format);
        Assert.Equal("Nada no período.", livro.Worksheet("Por serviço").Cell(5, 1).GetString());
        Assert.Equal(new DateTime(2027, 3, 10), livro.Worksheet("Por data prevista").Cell(5, 1).GetDateTime());
        Assert.Equal(0.25, livro.Worksheet("RSVP").Cell(10, 2).GetDouble());
    }
}
