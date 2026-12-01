using Project.Application.Negocio;
using Project.Domain.Tarefas;

namespace Project.Tests.Negocio;

/// <summary>SPEC-082 §12.3: montagem do relatório de tarefas, sem banco.</summary>
public class RelatorioTarefasTests
{
    private static readonly Guid Conta = Guid.NewGuid();
    private static readonly Guid Evento = Guid.NewGuid();
    private static readonly DateOnly Hoje = new(2026, 12, 2);

    [Theory]
    [InlineData("2026-11-30", "2026-12-06", "Semana de 30/11 a 06/12/2026")]
    [InlineData("2026-12-01", "2026-12-31", "Dezembro de 2026")]
    [InlineData("2026-12-28", "2027-01-03", "Semana de 28/12/2026 a 03/01/2027")]
    [InlineData("2026-12-03", "2026-12-10", "De 03/12 a 10/12/2026")]
    public void Periodo_em_texto(string inicio, string fim, string esperado) =>
        Assert.Equal(esperado, MontagemRelatorioTarefas.Periodo(DateOnly.Parse(inicio), DateOnly.Parse(fim)));

    [Fact]
    public void Sem_periodo_e_o_evento_inteiro_e_o_proximo_periodo_tem_o_mesmo_tamanho()
    {
        Assert.Equal("Evento inteiro", MontagemRelatorioTarefas.Periodo(null, null));
        Assert.Null(MontagemRelatorioTarefas.ProximoFim(null, null));
        Assert.Equal(new DateOnly(2026, 12, 13), MontagemRelatorioTarefas.ProximoFim(new DateOnly(2026, 11, 30), new DateOnly(2026, 12, 6)));
    }

    [Theory]
    [InlineData("+55", "(11) 98888-7777", "5511988887777")]
    [InlineData("+351", "912 345 678", "351912345678")]
    [InlineData("", "11988887777", "5511988887777")]
    [InlineData("+55", "", null)]
    [InlineData("+55", "1234", null)]
    public void WhatsApp_em_digitos(string ddi, string celular, string? esperado) =>
        Assert.Equal(esperado, MontagemRelatorioTarefas.WhatsApp(ddi, celular));

    [Fact]
    public void Para_a_cliente_so_o_papel_e_no_uso_interno_o_nome()
    {
        var assistente = Guid.NewGuid().ToString();
        var tarefa = Tarefa("Fechar buffet", VisibilidadeTarefa.Compartilhada, PapelResponsavel.Organizer);
        tarefa.Responsaveis.Add(new ResponsavelTarefa { Papel = PapelResponsavel.Assistente, ReferenciaId = assistente });
        tarefa.Responsaveis.Add(new ResponsavelTarefa { Papel = PapelResponsavel.Cliente });
        var nomes = new Dictionary<string, string> { [Conta.ToString()] = "Marina", [assistente] = "Ana" };

        Assert.Equal(["Equipe da assessoria", "Cliente"], MontagemRelatorioTarefas.Responsaveis(tarefa, PublicoRelatorio.Cliente, nomes, Conta));
        Assert.Equal(["Marina", "Ana", "Cliente"], MontagemRelatorioTarefas.Responsaveis(tarefa, PublicoRelatorio.Interno, nomes, Conta));
    }

    [Fact]
    public void Item_aberto_da_cliente_poe_a_tarefa_em_com_voce_e_item_feito_nao()
    {
        var comItem = Tarefa("Montar lista", VisibilidadeTarefa.Cliente, PapelResponsavel.Organizer, Hoje.AddDays(5));
        comItem.Checklist.Add(new ItemChecklistTarefa { Texto = "Padrinhos", ResponsavelPapel = PapelResponsavel.Cliente });
        var itemFeito = Tarefa("Escolher fotógrafo", VisibilidadeTarefa.Cliente, PapelResponsavel.Organizer, Hoje.AddDays(5));
        itemFeito.Checklist.Add(new ItemChecklistTarefa { Texto = "Orçamentos", Feito = true, ResponsavelPapel = PapelResponsavel.Cliente });
        itemFeito.Checklist.Add(new ItemChecklistTarefa { Texto = "Cancelado", Cancelado = true });

        var relatorio = Montar([comItem, itemFeito], PublicoRelatorio.Cliente, null, null);

        Assert.Equal(["Montar lista"], relatorio.ComCliente.Select(item => item.Titulo));
        Assert.Equal(["Escolher fotógrafo"], relatorio.Proximas.Select(item => item.Titulo));
        Assert.Equal((1, 1), (relatorio.Proximas[0].ChecklistFeitos, relatorio.Proximas[0].ChecklistTotal));
    }

    [Fact]
    public void Feito_no_periodo_usa_a_data_de_conclusao_em_brasilia_e_ignora_concluida_sem_data()
    {
        // 01/12 às 01h de Brasília = 01/12 04h UTC; 30/11 às 23h de Brasília = 01/12 02h UTC (fora do período).
        var dentro = Concluida("Dentro", new DateTimeOffset(2026, 12, 1, 4, 0, 0, TimeSpan.Zero));
        var vesperaEmBrasilia = Concluida("Véspera", new DateTimeOffset(2026, 12, 1, 2, 0, 0, TimeSpan.Zero));
        var antiga = Concluida("Antiga", null);

        var periodo = Montar([dentro, vesperaEmBrasilia, antiga], PublicoRelatorio.Cliente, new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 7));
        var inteiro = Montar([dentro, vesperaEmBrasilia, antiga], PublicoRelatorio.Cliente, null, null);

        Assert.Equal(["Dentro"], periodo.Concluidas.Select(item => item.Titulo));
        Assert.Equal(3, periodo.Resumo.Concluidas);
        Assert.Equal(3, inteiro.Concluidas.Count);
    }

    [Fact]
    public void So_eu_fica_fora_do_relatorio_da_cliente_inclusive_das_contagens()
    {
        var soEu = Tarefa("Conferir margem", VisibilidadeTarefa.SoEu, PapelResponsavel.Organizer, Hoje.AddDays(-2));
        var visivel = Tarefa("Fechar buffet", VisibilidadeTarefa.Compartilhada, PapelResponsavel.Organizer, Hoje.AddDays(-1));

        var cliente = Montar([soEu, visivel], PublicoRelatorio.Cliente, null, null);
        var interno = Montar([soEu, visivel], PublicoRelatorio.Interno, null, null);

        Assert.Equal((1, 1), (cliente.Resumo.Total, cliente.Resumo.Atrasadas));
        Assert.Equal(["Fechar buffet"], cliente.Atrasadas.Select(item => item.Titulo));
        Assert.Equal((2, 2), (interno.Resumo.Total, interno.Resumo.Atrasadas));
    }

    [Fact]
    public void Email_segue_as_opcoes_e_nao_leva_bloco_vazio()
    {
        var atrasada = Tarefa("Contratar banda", VisibilidadeTarefa.Cliente, PapelResponsavel.Organizer, Hoje.AddDays(-1));
        atrasada.Descricao = "Ver as três opções";
        var relatorio = Montar([atrasada], PublicoRelatorio.Cliente, null, null, "Marina Eventos");

        var semAtraso = MontagemRelatorioTarefas.Email(relatorio, new EnviarRelatorioTarefas(Evento, null, null, [Guid.NewGuid()], IncluirAtrasadas: false));
        var completo = MontagemRelatorioTarefas.Email(relatorio, new EnviarRelatorioTarefas(Evento, null, null, [Guid.NewGuid()], IncluirDescricao: true));

        Assert.Equal("Marina Eventos enviou o andamento do planejamento do evento Ana & Bia (evento inteiro).", semAtraso.Paragrafos[0]);
        Assert.DoesNotContain(semAtraso.Paragrafos, paragrafo => paragrafo.Contains("Em atraso", StringComparison.Ordinal));
        Assert.DoesNotContain(semAtraso.Paragrafos, paragrafo => paragrafo.StartsWith("Precisamos", StringComparison.Ordinal));
        Assert.Contains("Em atraso (1)", completo.Paragrafos);
        Assert.Contains("• Contratar banda · até 01/12\nVer as três opções", completo.Paragrafos);
        Assert.Equal("relatorio-tarefas", completo.Modelo);
        Assert.False(completo.DaAralu);
    }

    private static RelatorioTarefas Montar(Tarefa[] tarefas, PublicoRelatorio publico, DateOnly? inicio, DateOnly? fim, string? assessoria = null) =>
        MontagemRelatorioTarefas.Montar(
            tarefas,
            new Dictionary<Guid, string> { [Evento] = "Ana & Bia" },
            new Dictionary<Guid, string>(),
            new Dictionary<string, string>(),
            Conta,
            publico,
            inicio,
            fim,
            Hoje,
            assessoria,
            new EventoDoRelatorio(Evento, "Ana & Bia", null, null, null));

    private static Tarefa Tarefa(string titulo, VisibilidadeTarefa visibilidade, PapelResponsavel papel, DateOnly? prazo = null)
    {
        var tarefa = new Tarefa { Id = Guid.NewGuid(), EventoId = Evento, ContaId = Conta, Titulo = titulo, Visibilidade = visibilidade, Prazo = prazo };
        tarefa.Responsaveis.Add(new ResponsavelTarefa { Papel = papel, ReferenciaId = papel == PapelResponsavel.Organizer ? Conta.ToString() : null });
        return tarefa;
    }

    private static Tarefa Concluida(string titulo, DateTimeOffset? quando)
    {
        var tarefa = Tarefa(titulo, VisibilidadeTarefa.Compartilhada, PapelResponsavel.Organizer, Hoje);
        tarefa.Situacao = SituacaoTarefa.Concluida;
        tarefa.ConcluidaEm = quando;
        return tarefa;
    }
}
