using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Project.Infrastructure.Persistencia.Migrations
{
    /// <inheritdoc />
    public partial class RemoveModelosGlobais : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ModelosGlobais");

            migrationBuilder.DropIndex(
                name: "IX_Contas_Vitrine",
                table: "Contas");

            migrationBuilder.DropColumn(
                name: "Vitrine",
                table: "Contas");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "Vitrine",
                table: "Contas",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "ModelosGlobais",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Descricao = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    ModeloId = table.Column<Guid>(type: "uuid", nullable: false),
                    PublicadoEm = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    PublicadoPorUsuarioId = table.Column<string>(type: "text", nullable: false),
                    Tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ModelosGlobais", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ModelosGlobais_AspNetUsers_PublicadoPorUsuarioId",
                        column: x => x.PublicadoPorUsuarioId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Contas_Vitrine",
                table: "Contas",
                column: "Vitrine",
                unique: true,
                filter: "\"Vitrine\"");

            migrationBuilder.CreateIndex(
                name: "IX_ModelosGlobais_ModeloId",
                table: "ModelosGlobais",
                column: "ModeloId");

            migrationBuilder.CreateIndex(
                name: "IX_ModelosGlobais_PublicadoPorUsuarioId",
                table: "ModelosGlobais",
                column: "PublicadoPorUsuarioId");

            migrationBuilder.CreateIndex(
                name: "IX_ModelosGlobais_Tipo_ModeloId",
                table: "ModelosGlobais",
                columns: new[] { "Tipo", "ModeloId" },
                unique: true);
        }
    }
}
