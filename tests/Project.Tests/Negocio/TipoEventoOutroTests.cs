using Project.Application.Negocio;
using Project.Domain.Contratos;
using Project.Domain.Eventos;
using Project.Domain.Funil;

namespace Project.Tests.Negocio;

/// <summary>SPEC-072 (card #85): tipo de evento "Outro" com nome livre.</summary>
public class TipoEventoOutroTests
{
    [Theory]
    [InlineData(TipoEvento.Casamento, "Casamento")]
    [InlineData(TipoEvento.QuinzeAnos, "15 anos")]
    [InlineData(TipoEvento.Aniversario, "Aniversário")]
    [InlineData(TipoEvento.Corporativo, "Corporativo")]
    [InlineData(TipoEvento.Formatura, "Formatura")]
    public void Tipo_comum_usa_o_rotulo_e_ignora_o_nome_livre(TipoEvento tipo, string esperado)
    {
        Assert.Equal(esperado, TipoEventoTexto.Rotulo(tipo, "Bodas de prata"));
        Assert.Equal(esperado, TipoEventoTexto.Rotulo(tipo, null));
    }

    [Fact]
    public void Outro_usa_o_nome_livre_e_sem_ele_mostra_outro()
    {
        Assert.Equal("Bodas de prata", TipoEventoTexto.Rotulo(TipoEvento.Outro, "  Bodas de prata "));
        Assert.Equal("Outro", TipoEventoTexto.Rotulo(TipoEvento.Outro, null));
        Assert.Equal("Outro", TipoEventoTexto.Rotulo(TipoEvento.Outro, "   "));
        Assert.Equal("", TipoEventoTexto.Rotulo(null, "Bodas"));
    }

    [Fact]
    public void Todo_tipo_do_enum_tem_rotulo_proprio()
    {
        // Um tipo novo no enum sem rótulo cairia em "" nas tags de contrato e de orçamento.
        foreach (var tipo in Enum.GetValues<TipoEvento>())
        {
            Assert.NotEqual("", TipoEventoTexto.Rotulo(tipo, null));
        }
    }

    [Fact]
    public void Nome_livre_obrigatorio_ate_40_caracteres_e_uma_linha_so()
    {
        Assert.Equal(("Bodas de prata", null), TipoEventoTexto.Ler(TipoEvento.Outro, " Bodas de prata "));
        Assert.Equal((new string('a', 40), null), TipoEventoTexto.Ler(TipoEvento.Outro, new string('a', 40)));
        Assert.Equal((null, "Informe o tipo do evento."), TipoEventoTexto.Ler(TipoEvento.Outro, null));
        Assert.Equal((null, "Informe o tipo do evento."), TipoEventoTexto.Ler(TipoEvento.Outro, "   "));
        Assert.Equal((null, "O tipo do evento pode ter até 40 caracteres."), TipoEventoTexto.Ler(TipoEvento.Outro, new string('a', 41)));
        Assert.Equal((null, "Use só letras, números e pontuação no tipo do evento."), TipoEventoTexto.Ler(TipoEvento.Outro, "Bodas\nde prata"));
        Assert.Equal((null, "Use só letras, números e pontuação no tipo do evento."), TipoEventoTexto.Ler(TipoEvento.Outro, "Bodas\tde prata"));
    }

    [Fact]
    public void Fora_do_outro_o_nome_livre_e_ignorado_sem_erro()
    {
        Assert.Equal((null, null), TipoEventoTexto.Ler(TipoEvento.Casamento, "Bodas"));
        Assert.Equal((null, null), TipoEventoTexto.Ler(TipoEvento.Casamento, new string('a', 500)));
        Assert.Equal((null, null), TipoEventoTexto.Ler(null, "Bodas"));
    }

    [Fact]
    public void Outro_e_tipo_de_um_local_so()
    {
        Assert.True(EventoDaOportunidade.UmLocal(TipoEvento.Outro));
        Assert.False(EventoDaOportunidade.UmLocal(TipoEvento.Casamento));
        Assert.False(EventoDaOportunidade.UmLocal(TipoEvento.Formatura));
    }

    [Fact]
    public void Lead_outro_leva_o_local_para_a_recepcao_e_o_nome_livre_fica_no_evento()
    {
        var origem = new Oportunidade { TipoEvento = TipoEvento.Outro, TipoEventoOutro = "Chá revelação", LocalRecepcao = "Espaço Verde" };
        var evento = new Evento { Tipo = TipoEvento.Outro, TipoOutro = "Chá revelação", Cerimonia = new LocalEvento(), Recepcao = new LocalEvento() };

        EventoDaOportunidade.Completar(evento, origem);

        Assert.Equal("Espaço Verde", evento.Recepcao.Nome);
        Assert.Null(evento.Cerimonia.Nome);
    }

    [Fact]
    public void Tag_de_contrato_evento_tipo_usa_o_nome_livre_e_os_outros_tipos_o_rotulo()
    {
        Assert.Equal("Bodas de ouro", Valor(TipoEvento.Outro, "Bodas de ouro"));
        Assert.Equal("15 anos", Valor(TipoEvento.QuinzeAnos, "ignorado"));
        Assert.Equal("Casamento", Valor(TipoEvento.Casamento, null));
        Assert.Null(Valor(null, null));
    }

    [Fact]
    public void Tag_de_orcamento_tipo_evento_usa_o_nome_livre_e_em_html_sai_escapado()
    {
        var lead = new Oportunidade { Nome = "Lead", TipoEvento = TipoEvento.Outro, TipoEventoOutro = "Bodas de ouro" };
        Assert.Equal("Bodas de ouro", ParametrosOrcamento.Aplicar("{{tipo_evento}}", lead, null, new DateOnly(2026, 1, 1), null));

        var html = new Oportunidade { Nome = "Lead", TipoEvento = TipoEvento.Outro, TipoEventoOutro = "<b>Bodas</b> & cha" };
        Assert.Equal("<p>&lt;b&gt;Bodas&lt;/b&gt; &amp; cha</p>", ParametrosOrcamento.Aplicar("<p>{{tipo_evento}}</p>", html, null, new DateOnly(2026, 1, 1), null));

        Assert.Equal("", ParametrosOrcamento.Aplicar("{{tipo_evento}}", new Oportunidade { Nome = "Lead" }, null, new DateOnly(2026, 1, 1), null));
    }

    private static string? Valor(TipoEvento? tipo, string? outro)
    {
        var lead = new Oportunidade { Nome = "Lead", TipoEvento = tipo, TipoEventoOutro = outro };
        var contratante = ContratoPreenchimento.Contratante(lead, null);
        var valores = ContratoPreenchimento.Valores(contratante, lead, null, new OrcamentoFunil { Valor = 1000m }, new DateOnly(2026, 11, 21));
        return valores["evento_tipo"];
    }
}
