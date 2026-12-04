using System.Globalization;
using ClosedXML.Excel;
using Project.Application.Negocio;
using Project.Domain.Comum;
using Project.Domain.Tarefas;
using static Project.Infrastructure.Planilhas.EstiloPlanilhaAralu;

namespace Project.Infrastructure.Planilhas;

/// <summary>Relatórios de tarefas e do funil em .xlsx, no estilo do aralu (<see cref="EstiloPlanilhaAralu"/>).</summary>
public sealed class PlanilhaRelatoriosExcel : IPlanilhaRelatorios
{
    private static readonly CultureInfo Pt = CultureInfo.GetCultureInfo("pt-BR");

    private static readonly (string Nome, double Largura)[] ColunasTarefas =
    [
        ("Evento", 24),
        ("Tarefa", 36),
        ("Situação", 15),
        ("Prazo", 12),
        ("Responsáveis", 24),
        ("Prioridade", 11),
        ("Checklist", 10),
        ("Serviço ou etapa", 22),
        ("Concluída em", 13),
        ("Descrição", 50),
    ];

    public byte[] Tarefas(RelatorioTarefas relatorio)
    {
        using var livro = NovoLivro();
        var aba = livro.AddWorksheet("Tarefas");
        var colunas = ColunasTarefas.Length;
        var tarefas = relatorio.Todas;

        Titulo(aba, $"Relatório de tarefas · {relatorio.Evento?.Nome ?? "Todos os eventos"}", SubtituloTarefas(relatorio), colunas);
        Cabecalho(aba, LinhaCabecalho, ColunasTarefas.Select(coluna => coluna.Nome).ToArray());
        for (var i = 0; i < colunas; i++)
        {
            aba.Column(i + 1).Width = ColunasTarefas[i].Largura;
        }

        var linha = LinhaCabecalho + 1;
        var tons = new List<(int Linha, TomPlanilha Tom)>();
        foreach (var tarefa in tarefas)
        {
            aba.Cell(linha, 1).Value = tarefa.Evento;
            aba.Cell(linha, 2).Value = tarefa.Titulo;
            var (situacao, tom) = Situacao(tarefa);
            aba.Cell(linha, 3).Value = situacao;
            tons.Add((linha, tom));
            Data(aba.Cell(linha, 4), tarefa.Prazo);
            aba.Cell(linha, 5).Value = string.Join(", ", tarefa.Responsaveis);
            aba.Cell(linha, 6).Value = Prioridade(tarefa.Prioridade);
            if (tarefa.ChecklistTotal > 0)
            {
                aba.Cell(linha, 7).Value = $"{tarefa.ChecklistFeitos}/{tarefa.ChecklistTotal}";
            }

            aba.Cell(linha, 8).Value = tarefa.Servico ?? tarefa.Etapa ?? "";
            Data(aba.Cell(linha, 9), tarefa.ConcluidaEm is DateTimeOffset quando ? HorarioBrasil.Data(quando) : null);
            aba.Cell(linha, 10).Value = tarefa.Descricao?.Trim() ?? "";
            linha++;
        }

        var ultima = linha - 1;
        if (tarefas.Count == 0)
        {
            Vazio(aba, linha, "Nenhuma tarefa no período.");
            ultima = linha;
            linha++;
        }
        else
        {
            Corpo(aba, LinhaCabecalho + 1, ultima, colunas);
            foreach (var (linhaTom, tom) in tons)
            {
                Tom(aba.Cell(linhaTom, 3), tom);
            }

            aba.Range(LinhaCabecalho + 1, 2, ultima, 2).Style.Alignment.WrapText = true;
            aba.Range(LinhaCabecalho + 1, 10, ultima, 10).Style.Alignment.WrapText = true;
            aba.Range(LinhaCabecalho, 4, ultima, 4).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
            aba.Range(LinhaCabecalho, 7, ultima, 7).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            aba.Range(LinhaCabecalho, 9, ultima, 9).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        }

        var concluidas = tarefas.Count(tarefa => tarefa.Situacao == SituacaoTarefa.Concluida);
        var emAtraso = tarefas.Count(tarefa => tarefa.Situacao != SituacaoTarefa.Concluida && EmAtraso(tarefa));
        aba.Cell(linha, 1).Value = $"Total · {Plural(tarefas.Count, "tarefa", "tarefas")}";
        aba.Cell(linha, 2).Value = string.Join(" · ",
            Plural(concluidas, "concluída", "concluídas"),
            Plural(emAtraso, "em atraso", "em atraso"),
            Plural(tarefas.Count - concluidas - emAtraso, "aberta", "abertas"));
        Total(aba, linha, colunas);

        Finalizar(aba, LinhaCabecalho, ultima, colunas);
        return Salvar(livro);
    }

    public byte[] Funil(CatalogoRelatoriosFunil catalogo, DateOnly inicio, DateOnly fim, DateOnly emitidoEm)
    {
        using var livro = NovoLivro();
        var subtitulo = $"Relatórios do funil · período de {Dia(inicio)} a {Dia(fim)} · emitido em {Dia(emitidoEm)}";

        AbaFunil(livro, "Fechados x perdidos", "Negócios fechados x perdidos", subtitulo, "Situação", catalogo.FechadosPerdidos);
        AbaFunil(livro, "Por fonte", "Por fonte", subtitulo, "Fonte", catalogo.PorFonte);
        AbaFunil(livro, "Por serviço", "Por serviço ou produto", subtitulo, "Serviço ou produto", catalogo.PorServicoProduto);
        AbaFunil(livro, "Por estágio", "Por estágio", subtitulo, "Estágio", catalogo.PorEstagio);
        AbaRegiao(livro, subtitulo, catalogo.PorRegiao);
        AbaFunil(livro, "Por responsável", "Por responsável", subtitulo, "Responsável", catalogo.PorResponsavel);
        AbaFunil(livro, "Por data prevista", "Por data prevista", subtitulo, "Data prevista", catalogo.PorDataPrevista, chaveEhData: true);
        AbaFunil(livro, "Por motivo de descarte", "Por motivos de descarte", subtitulo, "Motivo", catalogo.PorMotivosDescarte);
        AbaRsvp(livro, subtitulo, catalogo.OportunidadesRsvp);
        return Salvar(livro);
    }

    private static void AbaFunil(
        XLWorkbook livro,
        string nomeAba,
        string titulo,
        string subtitulo,
        string chave,
        IReadOnlyList<LinhaRelatorioFunil> linhas,
        bool chaveEhData = false)
    {
        var aba = livro.AddWorksheet(nomeAba);
        Titulo(aba, titulo, subtitulo, 3);
        Cabecalho(aba, LinhaCabecalho, [chave, "Quantidade", "Valor"]);
        aba.Column(1).Width = 36;
        aba.Column(2).Width = 14;
        aba.Column(3).Width = 18;

        var linha = LinhaCabecalho + 1;
        foreach (var item in linhas)
        {
            if (chaveEhData && DateOnly.TryParseExact(item.Chave, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data))
            {
                Data(aba.Cell(linha, 1), data);
                aba.Cell(linha, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Left;
            }
            else
            {
                aba.Cell(linha, 1).Value = item.Chave;
            }

            aba.Cell(linha, 2).Value = item.Quantidade;
            aba.Cell(linha, 3).Value = item.Valor;
            linha++;
        }

        var ultima = FecharTabela(aba, linha, 3);
        var total = ultima + 1;
        aba.Cell(total, 1).Value = "Total";
        aba.Cell(total, 2).Value = linhas.Sum(item => item.Quantidade);
        aba.Cell(total, 3).Value = linhas.Sum(item => item.Valor);
        Total(aba, total, 3);
        FormatarNumeros(aba, total, colunaQuantidade: 2, colunaValor: 3);
        Finalizar(aba, LinhaCabecalho, ultima, 3);
    }

    private static void AbaRegiao(XLWorkbook livro, string subtitulo, IReadOnlyList<RegiaoRelatorioFunil> linhas)
    {
        var aba = livro.AddWorksheet("Por região");
        Titulo(aba, "Por região", subtitulo, 4);
        Cabecalho(aba, LinhaCabecalho, ["UF", "Cidade", "Quantidade", "Valor"]);
        aba.Column(1).Width = 10;
        aba.Column(2).Width = 30;
        aba.Column(3).Width = 14;
        aba.Column(4).Width = 18;

        var linha = LinhaCabecalho + 1;
        foreach (var item in linhas)
        {
            aba.Cell(linha, 1).Value = item.Uf;
            aba.Cell(linha, 2).Value = item.Cidade;
            aba.Cell(linha, 3).Value = item.Quantidade;
            aba.Cell(linha, 4).Value = item.Valor;
            linha++;
        }

        var ultima = FecharTabela(aba, linha, 4);
        var total = ultima + 1;
        aba.Cell(total, 1).Value = "Total";
        aba.Cell(total, 3).Value = linhas.Sum(item => item.Quantidade);
        aba.Cell(total, 4).Value = linhas.Sum(item => item.Valor);
        Total(aba, total, 4);
        FormatarNumeros(aba, total, colunaQuantidade: 3, colunaValor: 4);
        Finalizar(aba, LinhaCabecalho, ultima, 4);
    }

    private static void AbaRsvp(XLWorkbook livro, string subtitulo, RelatorioRsvpFunil rsvp)
    {
        var aba = livro.AddWorksheet("RSVP");
        Titulo(aba, "Oportunidades de RSVP", subtitulo, 2);
        Cabecalho(aba, LinhaCabecalho, ["Indicador", "Valor"]);
        aba.Column(1).Width = 30;
        aba.Column(2).Width = 16;

        (string Rotulo, int Valor)[] contagens =
        [
            ("Visualizações", rsvp.Visualizacoes),
            ("Cliques", rsvp.CliquesBotao),
            ("Contatados", rsvp.Contatados),
            ("Descartados", rsvp.Descartados),
            ("Geradas", rsvp.Geradas),
        ];
        var linha = LinhaCabecalho + 1;
        foreach (var (rotulo, valor) in contagens)
        {
            aba.Cell(linha, 1).Value = rotulo;
            aba.Cell(linha, 2).Value = valor;
            aba.Cell(linha, 2).Style.NumberFormat.Format = FormatoInteiro;
            linha++;
        }

        aba.Cell(linha, 1).Value = "Conversão";
        aba.Cell(linha, 2).Value = rsvp.Conversao / 100m;
        aba.Cell(linha, 2).Style.NumberFormat.Format = "0.00%";
        linha++;
        aba.Cell(linha, 1).Value = "Conversões anteriores";
        aba.Cell(linha, 2).Value = rsvp.ConversoesAnteriores;
        aba.Cell(linha, 2).Style.NumberFormat.Format = FormatoInteiro;

        Corpo(aba, LinhaCabecalho + 1, linha, 2);
        aba.Range(LinhaCabecalho, 2, linha, 2).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        Finalizar(aba, LinhaCabecalho, linha, 2);
    }

    /// <summary>Zebrado nas linhas escritas ou o aviso de vazio. Devolve a última linha da tabela.</summary>
    private static int FecharTabela(IXLWorksheet aba, int proximaLinha, int colunas)
    {
        if (proximaLinha == LinhaCabecalho + 1)
        {
            Vazio(aba, proximaLinha, "Nada no período.");
            return proximaLinha;
        }

        Corpo(aba, LinhaCabecalho + 1, proximaLinha - 1, colunas);
        return proximaLinha - 1;
    }

    private static void FormatarNumeros(IXLWorksheet aba, int ultima, int colunaQuantidade, int colunaValor)
    {
        aba.Range(LinhaCabecalho + 1, colunaQuantidade, ultima, colunaQuantidade).Style.NumberFormat.Format = FormatoInteiro;
        aba.Range(LinhaCabecalho + 1, colunaValor, ultima, colunaValor).Style.NumberFormat.Format = FormatoReal;
        aba.Range(LinhaCabecalho, colunaQuantidade, ultima, colunaValor).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
    }

    private static string SubtituloTarefas(RelatorioTarefas relatorio)
    {
        var partes = new List<string> { $"Emitido em {Dia(relatorio.EmitidoEm)}" };
        if (relatorio.Inicio is DateOnly inicio && relatorio.Fim is DateOnly fim)
        {
            partes.Add($"período de {Dia(inicio)} a {Dia(fim)}");
        }

        partes.Add(relatorio.Publico == PublicoRelatorio.Interno ? "visão interna" : "visão da cliente");
        if (!string.IsNullOrWhiteSpace(relatorio.Assessoria))
        {
            partes.Add(relatorio.Assessoria.Trim());
        }

        return string.Join(" · ", partes);
    }

    /// <summary>Mesmo texto da tela (<c>situacaoDaTarefa</c> no front): aberta com prazo vencido é "Em atraso".</summary>
    private static (string Texto, TomPlanilha Tom) Situacao(TarefaDoRelatorio tarefa) => tarefa.Situacao switch
    {
        SituacaoTarefa.Concluida => ("Concluída", TomPlanilha.Sucesso),
        _ when EmAtraso(tarefa) => ("Em atraso", TomPlanilha.Erro),
        SituacaoTarefa.EmAndamento => ("Em andamento", TomPlanilha.Informacao),
        _ => ("Pendente", TomPlanilha.Neutro),
    };

    private static bool EmAtraso(TarefaDoRelatorio tarefa) => tarefa.Atrasada || tarefa.Situacao == SituacaoTarefa.Atrasada;

    private static string Prioridade(PrioridadeTarefa prioridade) => prioridade switch
    {
        PrioridadeTarefa.Alta => "Alta",
        PrioridadeTarefa.Media => "Média",
        _ => "Baixa",
    };

    private static void Data(IXLCell celula, DateOnly? data)
    {
        if (data is not DateOnly dia)
        {
            return;
        }

        celula.Value = dia.ToDateTime(TimeOnly.MinValue);
        celula.Style.NumberFormat.Format = FormatoData;
    }

    private static string Dia(DateOnly data) => data.ToString("dd/MM/yyyy", Pt);

    private static string Plural(int quantidade, string singular, string plural) =>
        $"{quantidade} {(quantidade == 1 ? singular : plural)}";

    private static byte[] Salvar(XLWorkbook livro)
    {
        using var memoria = new MemoryStream();
        livro.SaveAs(memoria);
        return memoria.ToArray();
    }
}
