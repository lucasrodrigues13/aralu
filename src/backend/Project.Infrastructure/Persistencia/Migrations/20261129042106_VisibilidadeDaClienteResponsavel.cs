using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Infrastructure.Persistencia.Migrations
{
    /// <inheritdoc />
    public partial class VisibilidadeDaClienteResponsavel : Migration
    {
        /// <summary>
        /// SPEC-075 (card #90): só dados, o esquema não muda. Tarefa (e tarefa de modelo) com Cliente entre os
        /// responsáveis, da tarefa ou de um item da checklist, e visibilidade "Só eu" passa para "Cliente".
        /// Os enums são gravados como texto; os papéis do modelo ficam separados por vírgula, então a
        /// comparação é pelo papel inteiro. São só UPDATEs, sem título nem id em lugar nenhum (o script idempotente
        /// roda isto dentro de um bloco PL/pgSQL, onde não cabe um DO aninhado).
        /// </summary>
        public const string SqlDeDados = """
            UPDATE "Tarefas" t SET "Visibilidade" = 'Cliente'
            WHERE t."Visibilidade" = 'SoEu'
              AND (EXISTS (SELECT 1 FROM "ResponsaveisTarefa" r WHERE r."TarefaId" = t."Id" AND r."Papel" = 'Cliente')
                   OR EXISTS (SELECT 1 FROM "ItensChecklistTarefa" i WHERE i."TarefaId" = t."Id" AND i."ResponsavelPapel" = 'Cliente'));

            UPDATE "TarefaModelo" m SET "Visibilidade" = 'Cliente'
            WHERE m."Visibilidade" = 'SoEu'
              AND (',' || m."Responsaveis" || ',' LIKE '%,Cliente,%'
                   OR EXISTS (SELECT 1 FROM "ItensChecklistTarefaModelo" i WHERE i."TarefaModeloId" = m."Id" AND i."ResponsavelPapel" = 'Cliente'));
            """;

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(SqlDeDados);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Sem volta: não dá para saber quais linhas eram "Só eu" antes da troca.
        }
    }
}
