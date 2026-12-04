namespace Project.Domain.Modelos;

/// <summary>Os 9 tipos de modelo da tela Modelos (SPEC-084).</summary>
public enum TipoModeloGlobal
{
    Evento = 0,
    Contrato = 1,
    Briefing = 2,
    Roteiro = 3,
    Cronograma = 4,
    Inspiracao = 5,
    Mensagem = 6,
    ServicoFunil = 7,
    OrcamentoFunil = 8,
}

/// <summary>
/// Catálogo dos modelos globais publicados (SPEC-084). O modelo em si é um modelo comum da conta vitrine;
/// esta linha só diz que ele está publicado. Tabela da plataforma: não tem ContaId, como Planos.
/// <see cref="ModeloId"/> não tem chave estrangeira, porque aponta para uma de nove tabelas conforme o <see cref="Tipo"/>.
/// </summary>
public sealed class ModeloGlobal
{
    public const int DescricaoMaxima = 300;

    public Guid Id { get; set; }

    public TipoModeloGlobal Tipo { get; set; }

    public Guid ModeloId { get; set; }

    public string? Descricao { get; set; }

    public DateTimeOffset PublicadoEm { get; set; }

    public string PublicadoPorUsuarioId { get; set; } = "";
}

/// <summary>Nome do tipo nas rotas (<c>/modelos-globais/{tipo}/{id}</c>).</summary>
public static class TiposModeloGlobal
{
    private static readonly (TipoModeloGlobal Tipo, string Rota)[] Rotas =
    [
        (TipoModeloGlobal.Evento, "evento"),
        (TipoModeloGlobal.Contrato, "contrato"),
        (TipoModeloGlobal.Briefing, "briefing"),
        (TipoModeloGlobal.Roteiro, "roteiro"),
        (TipoModeloGlobal.Cronograma, "cronograma"),
        (TipoModeloGlobal.Inspiracao, "inspiracao"),
        (TipoModeloGlobal.Mensagem, "mensagem"),
        (TipoModeloGlobal.ServicoFunil, "servico-funil"),
        (TipoModeloGlobal.OrcamentoFunil, "orcamento-funil"),
    ];

    public static string Rota(TipoModeloGlobal tipo) => Rotas.First(item => item.Tipo == tipo).Rota;

    public static TipoModeloGlobal? DaRota(string? rota)
    {
        foreach (var item in Rotas)
        {
            if (string.Equals(item.Rota, rota, StringComparison.OrdinalIgnoreCase))
            {
                return item.Tipo;
            }
        }

        return null;
    }
}
