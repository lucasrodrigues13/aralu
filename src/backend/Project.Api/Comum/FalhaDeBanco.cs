using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Project.Api.Comum;

/// <summary>
/// Log de falha do banco sem dado pessoal (card #114). O EF e o Npgsql gravariam a exceção inteira; se uma restrição única
/// tiver e-mail, CPF ou telefone, o valor poderia ir junto. Aqui saem só o código do erro, a tabela e a restrição.
/// </summary>
public static class FalhaDeBanco
{
    /// <summary>Categorias do EF que gravam a exceção inteira quando o banco falha. Nelas só passa o nível Warning.</summary>
    public static readonly string[] CategoriasComExcecao =
    [
        "Microsoft.EntityFrameworkCore.Database.Command",
        "Microsoft.EntityFrameworkCore.Update",
        "Microsoft.EntityFrameworkCore.Query",
    ];

    /// <summary>Código SQL, tabela e restrição da falha do Postgres; nulo quando a falha não veio do banco.</summary>
    public static (string? CodigoSql, string? Tabela, string? Restricao)? Resumo(Exception? erro)
    {
        var postgres = erro as PostgresException ?? (erro as DbUpdateException)?.InnerException as PostgresException;
        return postgres is null ? null : (postgres.SqlState, postgres.TableName, postgres.ConstraintName);
    }
}
