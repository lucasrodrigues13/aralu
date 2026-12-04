using ClosedXML.Excel;

namespace Project.Infrastructure.Planilhas;

/// <summary>Tom de estado numa célula: cor e palavra juntas, como na tela (docs/marca/regras-de-design.md §4).</summary>
public enum TomPlanilha
{
    Neutro,
    Sucesso,
    Alerta,
    Erro,
    Informacao,
}

/// <summary>
/// Identidade do aralu nas planilhas que o sistema gera (docs/marca/regras-de-design.md §4): Petróleo no título e no
/// cabeçalho, Creme no zebrado, Céu no total e o Dourado só como filete, nunca em texto. A fonte fica a padrão do Excel,
/// porque quem não tem a fonte da marca instalada veria outra no lugar.
/// </summary>
public static class EstiloPlanilhaAralu
{
    public const string FormatoReal = "\"R$\" #,##0.00";
    public const string FormatoData = "dd/mm/yyyy";
    public const string FormatoInteiro = "#,##0";

    /// <summary>Linha do cabeçalho nas planilhas de relatório: título, subtítulo, um respiro e a tabela.</summary>
    public const int LinhaCabecalho = 4;

    public static readonly XLColor Petroleo = XLColor.FromHtml("#0F4D5C");
    public static readonly XLColor Creme = XLColor.FromHtml("#F7F4ED");
    public static readonly XLColor Ceu = XLColor.FromHtml("#DDF1F7");
    public static readonly XLColor Dourado = XLColor.FromHtml("#A67C2E");
    public static readonly XLColor Tinta = XLColor.FromHtml("#132328");
    public static readonly XLColor Neutro600 = XLColor.FromHtml("#515D61");
    public static readonly XLColor Divisoria = XLColor.FromHtml("#DDD8D0");
    public static readonly XLColor Branco = XLColor.White;

    /// <summary>Livro com a cor de texto da marca. Chame antes de criar as abas.</summary>
    public static XLWorkbook NovoLivro()
    {
        var livro = new XLWorkbook();
        livro.Style.Font.FontColor = Tinta;
        return livro;
    }

    /// <summary>Título em Petróleo, subtítulo em cinza e o filete dourado embaixo, nas linhas 1 e 2.</summary>
    public static void Titulo(IXLWorksheet aba, string titulo, string subtitulo, int colunas)
    {
        var celulaTitulo = aba.Cell(1, 1);
        celulaTitulo.Value = titulo;
        celulaTitulo.Style.Font.Bold = true;
        celulaTitulo.Style.Font.FontSize = 16;
        celulaTitulo.Style.Font.FontColor = Petroleo;
        aba.Row(1).Height = 26;

        var celulaSubtitulo = aba.Cell(2, 1);
        celulaSubtitulo.Value = subtitulo;
        celulaSubtitulo.Style.Font.FontColor = Neutro600;
        aba.Row(2).Height = 18;

        var filete = aba.Range(2, 1, 2, Math.Max(colunas, 1)).Style.Border;
        filete.BottomBorder = XLBorderStyleValues.Medium;
        filete.BottomBorderColor = Dourado;
        aba.Row(3).Height = 8;
    }

    /// <summary>Cabeçalho da tabela: fundo Petróleo, texto branco em negrito.</summary>
    public static void Cabecalho(IXLWorksheet aba, int linha, IReadOnlyList<string> colunas)
    {
        for (var i = 0; i < colunas.Count; i++)
        {
            aba.Cell(linha, i + 1).Value = colunas[i];
        }

        var faixa = aba.Range(linha, 1, linha, colunas.Count);
        faixa.Style.Fill.BackgroundColor = Petroleo;
        faixa.Style.Font.FontColor = Branco;
        faixa.Style.Font.Bold = true;
        faixa.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        aba.Row(linha).Height = 22;
    }

    /// <summary>Linhas de dados: zebrado branco e Creme, divisória fina e alinhamento ao topo.</summary>
    public static void Corpo(IXLWorksheet aba, int primeira, int ultima, int colunas)
    {
        if (ultima < primeira)
        {
            return;
        }

        var faixa = aba.Range(primeira, 1, ultima, colunas);
        faixa.Style.Alignment.Vertical = XLAlignmentVerticalValues.Top;
        faixa.Style.Border.BottomBorder = XLBorderStyleValues.Thin;
        faixa.Style.Border.BottomBorderColor = Divisoria;
        for (var linha = primeira + 1; linha <= ultima; linha += 2)
        {
            aba.Range(linha, 1, linha, colunas).Style.Fill.BackgroundColor = Creme;
        }
    }

    /// <summary>Aviso de lista vazia logo abaixo do cabeçalho.</summary>
    public static void Vazio(IXLWorksheet aba, int linha, string texto)
    {
        var celula = aba.Cell(linha, 1);
        celula.Value = texto;
        celula.Style.Font.Italic = true;
        celula.Style.Font.FontColor = Neutro600;
    }

    /// <summary>Linha de total: fundo Céu, texto Petróleo em negrito e borda de cima em Petróleo.</summary>
    public static void Total(IXLWorksheet aba, int linha, int colunas)
    {
        var faixa = aba.Range(linha, 1, linha, colunas);
        faixa.Style.Fill.BackgroundColor = Ceu;
        faixa.Style.Font.FontColor = Petroleo;
        faixa.Style.Font.Bold = true;
        faixa.Style.Border.TopBorder = XLBorderStyleValues.Thin;
        faixa.Style.Border.TopBorderColor = Petroleo;
        aba.Row(linha).Height = 20;
    }

    /// <summary>Estado na célula com o fundo 50 e o texto 700 do tom (combinações já medidas para WCAG AA).</summary>
    public static void Tom(IXLCell celula, TomPlanilha tom)
    {
        var (fundo, texto) = tom switch
        {
            TomPlanilha.Sucesso => ("#ECF9EF", "#03572A"),
            TomPlanilha.Alerta => ("#FFF2E9", "#823D00"),
            TomPlanilha.Erro => ("#FFF0EE", "#8E1818"),
            TomPlanilha.Informacao => ("#EDF6FF", "#194685"),
            _ => ("#EDE9E1", "#38464B"),
        };
        celula.Style.Fill.BackgroundColor = XLColor.FromHtml(fundo);
        celula.Style.Font.FontColor = XLColor.FromHtml(texto);
    }

    /// <summary>
    /// Fecha a aba de relatório: congela até o cabeçalho, filtro nas colunas, sem linhas de grade, guia em Petróleo e
    /// impressão em paisagem na largura da página, com o cabeçalho repetido e o rodapé "aralu · página X de Y".
    /// </summary>
    public static void Finalizar(IXLWorksheet aba, int linhaCabecalho, int ultimaLinhaDados, int colunas)
    {
        aba.SheetView.FreezeRows(linhaCabecalho);
        aba.Range(linhaCabecalho, 1, Math.Max(ultimaLinhaDados, linhaCabecalho), colunas).SetAutoFilter();
        aba.ShowGridLines = false;
        aba.SetTabColor(Petroleo);
        Impressao(aba, linhaCabecalho);
    }

    /// <summary>
    /// Modelo de importação: o cabeçalho continua na linha 1 (a leitura depende disso), só ganha as cores da marca.
    /// </summary>
    public static void CabecalhoModelo(IXLWorksheet aba, int colunas)
    {
        var faixa = aba.Range(1, 1, 1, colunas);
        faixa.Style.Fill.BackgroundColor = Petroleo;
        faixa.Style.Font.FontColor = Branco;
        faixa.Style.Font.Bold = true;
        faixa.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        aba.Row(1).Height = 22;
        aba.SheetView.FreezeRows(1);
        aba.SetTabColor(Petroleo);
    }

    /// <summary>Aba "Instruções" dos modelos: título em Petróleo e texto com quebra de linha.</summary>
    public static void Instrucoes(IXLWorksheet aba, int linhas)
    {
        var titulo = aba.Cell(1, 1);
        titulo.Style.Font.Bold = true;
        titulo.Style.Font.FontSize = 14;
        titulo.Style.Font.FontColor = Petroleo;
        aba.Row(1).Height = 24;
        aba.Column(1).Width = 120;
        if (linhas > 1)
        {
            aba.Range(2, 1, linhas, 1).Style.Alignment.WrapText = true;
        }

        aba.ShowGridLines = false;
    }

    private static void Impressao(IXLWorksheet aba, int linhaCabecalho)
    {
        var pagina = aba.PageSetup;
        pagina.PageOrientation = XLPageOrientation.Landscape;
        pagina.PaperSize = XLPaperSize.A4Paper;
        pagina.FitToPages(1, 0);
        pagina.SetRowsToRepeatAtTop(linhaCabecalho, linhaCabecalho);
        pagina.Margins.Left = 0.4;
        pagina.Margins.Right = 0.4;
        pagina.Margins.Top = 0.5;
        pagina.Margins.Bottom = 0.6;
        var rodape = pagina.Footer.Center;
        rodape.AddText("aralu · página ", XLHFOccurrence.AllPages);
        rodape.AddText(XLHFPredefinedText.PageNumber, XLHFOccurrence.AllPages);
        rodape.AddText(" de ", XLHFOccurrence.AllPages);
        rodape.AddText(XLHFPredefinedText.NumberOfPages, XLHFOccurrence.AllPages);
    }
}
