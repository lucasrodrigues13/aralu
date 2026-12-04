using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Infrastructure.Persistencia.Migrations
{
    /// <inheritdoc />
    public partial class ContratoFunilArquivoAssinado : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "AssinadoArquivoId",
                table: "ContratosFunil",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AssinadoArquivoNome",
                table: "ContratosFunil",
                type: "character varying(260)",
                maxLength: 260,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AssinadoArquivoTipoConteudo",
                table: "ContratosFunil",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ContratosFunil_AssinadoArquivoId",
                table: "ContratosFunil",
                column: "AssinadoArquivoId");

            migrationBuilder.AddForeignKey(
                name: "FK_ContratosFunil_Arquivos_AssinadoArquivoId",
                table: "ContratosFunil",
                column: "AssinadoArquivoId",
                principalTable: "Arquivos",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ContratosFunil_Arquivos_AssinadoArquivoId",
                table: "ContratosFunil");

            migrationBuilder.DropIndex(
                name: "IX_ContratosFunil_AssinadoArquivoId",
                table: "ContratosFunil");

            migrationBuilder.DropColumn(
                name: "AssinadoArquivoId",
                table: "ContratosFunil");

            migrationBuilder.DropColumn(
                name: "AssinadoArquivoNome",
                table: "ContratosFunil");

            migrationBuilder.DropColumn(
                name: "AssinadoArquivoTipoConteudo",
                table: "ContratosFunil");
        }
    }
}
