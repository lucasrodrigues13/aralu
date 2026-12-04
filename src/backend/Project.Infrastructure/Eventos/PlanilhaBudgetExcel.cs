using System.Globalization;
using ClosedXML.Excel;
using Project.Application.Negocio;
using Project.Domain.Comum;
using static Project.Infrastructure.Planilhas.EstiloPlanilhaAralu;

namespace Project.Infrastructure.Eventos;

/// <summary>Planejamento de budget em Excel (SPEC-029 §6.6, RF-097), no estilo do aralu.</summary>
public sealed class PlanilhaBudgetExcel : IPlanilhaBudget
{
    private static readonly CultureInfo Pt = CultureInfo.GetCultureInfo("pt-BR");

    public byte[] Gerar(string evento, decimal budget, IReadOnlyList<LinhaPlanilhaBudget> linhas)
    {
        using var livro = NovoLivro();
        var aba = livro.AddWorksheet("Orçamento");
        var emitido = HorarioBrasil.Data(DateTimeOffset.UtcNow).ToString("dd/MM/yyyy", Pt);
        Titulo(aba, $"Orçamento · {evento}", $"Orçamento do evento: {budget.ToString("C", Pt)} · emitido em {emitido}", 3);
        Cabecalho(aba, LinhaCabecalho, ["Serviço", "Estimado", "Contratado"]);
        aba.Column(1).Width = 40;
        aba.Column(2).Width = 18;
        aba.Column(3).Width = 18;

        var linha = LinhaCabecalho + 1;
        foreach (var item in linhas)
        {
            aba.Cell(linha, 1).Value = item.Servico;
            aba.Cell(linha, 2).Value = item.Estimado;
            aba.Cell(linha, 3).Value = item.Contratado;
            linha++;
        }

        var ultima = linha - 1;
        if (linhas.Count == 0)
        {
            Vazio(aba, linha, "Nenhum serviço no evento.");
            ultima = linha;
            linha++;
        }
        else
        {
            Corpo(aba, LinhaCabecalho + 1, ultima, 3);
        }

        aba.Cell(linha, 1).Value = "Total";
        aba.Cell(linha, 2).Value = linhas.Sum(item => item.Estimado);
        aba.Cell(linha, 3).Value = linhas.Sum(item => item.Contratado);
        Total(aba, linha, 3);

        aba.Range(LinhaCabecalho + 1, 2, linha, 3).Style.NumberFormat.Format = FormatoReal;
        aba.Range(LinhaCabecalho, 2, linha, 3).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        Finalizar(aba, LinhaCabecalho, ultima, 3);

        using var memoria = new MemoryStream();
        livro.SaveAs(memoria);
        return memoria.ToArray();
    }
}
