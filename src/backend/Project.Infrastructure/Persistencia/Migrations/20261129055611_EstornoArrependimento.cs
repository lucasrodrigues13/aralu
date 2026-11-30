using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Infrastructure.Persistencia.Migrations
{
    /// <inheritdoc />
    public partial class EstornoArrependimento : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "EstornadaEm",
                table: "CobrancasAssinatura",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EstornoErro",
                table: "CobrancasAssinatura",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "EstornoSolicitadoEm",
                table: "CobrancasAssinatura",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "EstornoTentativas",
                table: "CobrancasAssinatura",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "Origem",
                table: "CobrancasAssinatura",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "Mensal");

            migrationBuilder.AddColumn<string>(
                name: "CobrancaContratacaoId",
                table: "Assinaturas",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EstornadaEm",
                table: "CobrancasAssinatura");

            migrationBuilder.DropColumn(
                name: "EstornoErro",
                table: "CobrancasAssinatura");

            migrationBuilder.DropColumn(
                name: "EstornoSolicitadoEm",
                table: "CobrancasAssinatura");

            migrationBuilder.DropColumn(
                name: "EstornoTentativas",
                table: "CobrancasAssinatura");

            migrationBuilder.DropColumn(
                name: "Origem",
                table: "CobrancasAssinatura");

            migrationBuilder.DropColumn(
                name: "CobrancaContratacaoId",
                table: "Assinaturas");
        }
    }
}
