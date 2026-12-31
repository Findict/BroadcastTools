using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddSeriesLogo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "LogoId",
                table: "Series",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Series_LogoId",
                table: "Series",
                column: "LogoId");

            migrationBuilder.AddForeignKey(
                name: "FK_Series_Logos_LogoId",
                table: "Series",
                column: "LogoId",
                principalTable: "Logos",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Series_Logos_LogoId",
                table: "Series");

            migrationBuilder.DropIndex(
                name: "IX_Series_LogoId",
                table: "Series");

            migrationBuilder.DropColumn(
                name: "LogoId",
                table: "Series");
        }
    }
}
