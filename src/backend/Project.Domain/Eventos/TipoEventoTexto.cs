using Project.Domain.Comum;

namespace Project.Domain.Eventos;

/// <summary>
/// Texto do tipo do evento (SPEC-072): o rótulo de cada tipo e, no tipo "Outro", o nome livre digitado pela
/// organizadora. Única regra do backend: contrato, orçamento, lead e agenda usam esta função.
/// </summary>
public static class TipoEventoTexto
{
    public const int NomeMaximo = 40;

    /// <summary>
    /// Texto do tipo. "Outro" mostra o nome livre; sem ele (dado antigo ou inválido) mostra "Outro".
    /// Sem tipo escolhido, texto vazio. Mesmo padrão de <c>OrigensFunil.Texto(fonte, outro)</c>.
    /// </summary>
    public static string Rotulo(TipoEvento? tipo, string? outro) => tipo switch
    {
        TipoEvento.Casamento => "Casamento",
        TipoEvento.QuinzeAnos => "15 anos",
        TipoEvento.Aniversario => "Aniversário",
        TipoEvento.Corporativo => "Corporativo",
        TipoEvento.Formatura => "Formatura",
        TipoEvento.Outro => Texto.Limpo(outro) ?? "Outro",
        _ => "",
    };

    /// <summary>
    /// Confere o nome livre do tipo. Devolve o texto limpo que deve ser gravado (nulo fora do "Outro": o que vier é
    /// ignorado) ou a mensagem de erro (SPEC-072 §5.2).
    /// </summary>
    public static (string? Texto, string? Erro) Ler(TipoEvento? tipo, string? outro)
    {
        if (tipo != TipoEvento.Outro)
        {
            return (null, null);
        }

        var limpo = Texto.Limpo(outro);
        if (limpo is null)
        {
            return (null, "Informe o tipo do evento.");
        }

        if (limpo.Any(char.IsControl))
        {
            return (null, "Use só letras, números e pontuação no tipo do evento.");
        }

        return limpo.Length > NomeMaximo
            ? (null, "O tipo do evento pode ter até 40 caracteres.")
            : (limpo, null);
    }
}
