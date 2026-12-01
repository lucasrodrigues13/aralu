using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Infrastructure.Persistencia.Migrations
{
    /// <inheritdoc />
    public partial class ConvitePromocional : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ConvitePromocionalId",
                table: "Assinaturas",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "DescontoValor",
                table: "Assinaturas",
                type: "numeric(12,2)",
                precision: 12,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ConvitesPromocionais",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Codigo = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Nome = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    PlanoId = table.Column<Guid>(type: "uuid", nullable: true),
                    DiasDeTrial = table.Column<int>(type: "integer", nullable: false),
                    DescontoPercentual = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                    DescontoValor = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: true),
                    MesesDeDesconto = table.Column<int>(type: "integer", nullable: true),
                    LimiteDeUsos = table.Column<int>(type: "integer", nullable: true),
                    Usos = table.Column<int>(type: "integer", nullable: false),
                    ValidoAte = table.Column<DateOnly>(type: "date", nullable: true),
                    Ativo = table.Column<bool>(type: "boolean", nullable: false),
                    CriadoEm = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    AtualizadoEm = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ConvitesPromocionais", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ConvitesPromocionais_Planos_PlanoId",
                        column: x => x.PlanoId,
                        principalTable: "Planos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Assinaturas_ConvitePromocionalId",
                table: "Assinaturas",
                column: "ConvitePromocionalId");

            migrationBuilder.CreateIndex(
                name: "IX_ConvitesPromocionais_Codigo",
                table: "ConvitesPromocionais",
                column: "Codigo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ConvitesPromocionais_PlanoId",
                table: "ConvitesPromocionais",
                column: "PlanoId");

            migrationBuilder.AddForeignKey(
                name: "FK_Assinaturas_ConvitesPromocionais_ConvitePromocionalId",
                table: "Assinaturas",
                column: "ConvitePromocionalId",
                principalTable: "ConvitesPromocionais",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Assinaturas_ConvitesPromocionais_ConvitePromocionalId",
                table: "Assinaturas");

            migrationBuilder.DropTable(
                name: "ConvitesPromocionais");

            migrationBuilder.DropIndex(
                name: "IX_Assinaturas_ConvitePromocionalId",
                table: "Assinaturas");

            migrationBuilder.DropColumn(
                name: "ConvitePromocionalId",
                table: "Assinaturas");

            migrationBuilder.DropColumn(
                name: "DescontoValor",
                table: "Assinaturas");
        }
    }
}
