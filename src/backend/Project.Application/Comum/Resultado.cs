namespace Project.Application.Comum;

/// <param name="Motivo">Detalhe para o front quando o código sozinho não basta (ex.: motivo da senha recusada: curta, comum, regras).</param>
public sealed record Falha(string Codigo, string Mensagem, string? Motivo = null);

public sealed class Resultado<T>
{
    private Resultado(T? valor, Falha? falha)
    {
        Valor = valor;
        Falha = falha;
    }

    public T? Valor { get; }

    public Falha? Falha { get; }

    public bool Ok => Falha is null;

    public static Resultado<T> Sucesso(T valor) => new(valor, null);

    public static Resultado<T> Erro(string codigo, string mensagem, string? motivo = null) => new(default, new Falha(codigo, mensagem, motivo));
}

public static class Codigos
{
    public const string Validacao = "validacao";
    public const string Indisponivel = "indisponivel";
    public const string Proibido = "proibido";
    public const string Conflito = "conflito";
}
