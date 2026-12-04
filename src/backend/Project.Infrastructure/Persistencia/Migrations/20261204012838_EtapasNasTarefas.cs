using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Infrastructure.Persistencia.Migrations
{
    /// <inheritdoc />
    public partial class EtapasNasTarefas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "EtapaEventoId",
                table: "Tarefas",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "EtapaModeloId",
                table: "TarefaModelo",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "EtapaEvento",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ContaId = table.Column<Guid>(type: "uuid", nullable: false),
                    EventoId = table.Column<Guid>(type: "uuid", nullable: false),
                    Nome = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Ordem = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EtapaEvento", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EtapaEvento_Contas_ContaId",
                        column: x => x.ContaId,
                        principalTable: "Contas",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EtapaEvento_Eventos_EventoId",
                        column: x => x.EventoId,
                        principalTable: "Eventos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "EtapaModelo",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ContaId = table.Column<Guid>(type: "uuid", nullable: false),
                    ModeloId = table.Column<Guid>(type: "uuid", nullable: false),
                    Nome = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Ordem = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EtapaModelo", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EtapaModelo_Contas_ContaId",
                        column: x => x.ContaId,
                        principalTable: "Contas",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EtapaModelo_Modelos_ModeloId",
                        column: x => x.ModeloId,
                        principalTable: "Modelos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Tarefas_EtapaEventoId",
                table: "Tarefas",
                column: "EtapaEventoId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Tarefas_ServicoOuEtapa",
                table: "Tarefas",
                sql: "\"ServicoEventoId\" IS NULL OR \"EtapaEventoId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_TarefaModelo_EtapaModeloId",
                table: "TarefaModelo",
                column: "EtapaModeloId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_TarefaModelo_ServicoOuEtapa",
                table: "TarefaModelo",
                sql: "\"ServicoModeloId\" IS NULL OR \"EtapaModeloId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_EtapaEvento_ContaId",
                table: "EtapaEvento",
                column: "ContaId");

            migrationBuilder.CreateIndex(
                name: "IX_EtapaEvento_EventoId",
                table: "EtapaEvento",
                column: "EventoId");

            migrationBuilder.CreateIndex(
                name: "IX_EtapaModelo_ContaId",
                table: "EtapaModelo",
                column: "ContaId");

            migrationBuilder.CreateIndex(
                name: "IX_EtapaModelo_ModeloId",
                table: "EtapaModelo",
                column: "ModeloId");

            migrationBuilder.AddForeignKey(
                name: "FK_TarefaModelo_EtapaModelo_EtapaModeloId",
                table: "TarefaModelo",
                column: "EtapaModeloId",
                principalTable: "EtapaModelo",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Tarefas_EtapaEvento_EtapaEventoId",
                table: "Tarefas",
                column: "EtapaEventoId",
                principalTable: "EtapaEvento",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TarefaModelo_EtapaModelo_EtapaModeloId",
                table: "TarefaModelo");

            migrationBuilder.DropForeignKey(
                name: "FK_Tarefas_EtapaEvento_EtapaEventoId",
                table: "Tarefas");

            migrationBuilder.DropTable(
                name: "EtapaEvento");

            migrationBuilder.DropTable(
                name: "EtapaModelo");

            migrationBuilder.DropIndex(
                name: "IX_Tarefas_EtapaEventoId",
                table: "Tarefas");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Tarefas_ServicoOuEtapa",
                table: "Tarefas");

            migrationBuilder.DropIndex(
                name: "IX_TarefaModelo_EtapaModeloId",
                table: "TarefaModelo");

            migrationBuilder.DropCheckConstraint(
                name: "CK_TarefaModelo_ServicoOuEtapa",
                table: "TarefaModelo");

            migrationBuilder.DropColumn(
                name: "EtapaEventoId",
                table: "Tarefas");

            migrationBuilder.DropColumn(
                name: "EtapaModeloId",
                table: "TarefaModelo");
        }
    }
}
