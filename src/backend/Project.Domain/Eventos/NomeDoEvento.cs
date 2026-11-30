namespace Project.Domain.Eventos;

public static class NomeDoEvento
{
    /// <summary>
    /// Nome do evento. Casamento com os dois nomes vira "A &amp; B"; com um só, é o nome informado (SPEC-008 v4).
    /// </summary>
    public static string? Montar(TipoEvento tipo, string? primeiro, string? segundo)
    {
        var a = Comum.Texto.Limpo(primeiro);
        if (tipo != TipoEvento.Casamento)
        {
            return a;
        }

        var b = Comum.Texto.Limpo(segundo);
        if (a is null || b is null)
        {
            return a ?? b;
        }

        return $"{a} & {b}";
    }

    public const int NomeMaximo = 200;

    public const int NomeDoCasalMaximo = 120;

    /// <summary>Nome do evento enviado na edição (SPEC-073 §5.3). Devolve o erro ou null quando vale.</summary>
    public static string? ErroDoNome(string? nome)
    {
        var limpo = Comum.Texto.Limpo(nome);
        if (limpo is null)
        {
            return "Informe o nome do evento.";
        }

        if (limpo.Any(char.IsControl))
        {
            return "O nome do evento deve ter uma linha só.";
        }

        return limpo.Length > NomeMaximo ? "O nome do evento pode ter até 200 caracteres." : null;
    }

    /// <summary>Nome 1 e Nome 2 do casal: até 120 caracteres cada (SPEC-073 §5.3.3).</summary>
    public static string? ErroDosNomesDoCasal(string? primeiro, string? segundo) =>
        Comum.Texto.Limpo(primeiro)?.Length > NomeDoCasalMaximo || Comum.Texto.Limpo(segundo)?.Length > NomeDoCasalMaximo
            ? "Cada nome pode ter até 120 caracteres."
            : null;
}
