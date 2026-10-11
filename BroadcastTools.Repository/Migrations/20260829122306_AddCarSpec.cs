using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddCarSpec : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CarSpecId",
                table: "Teams",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "DbCarSpec",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Name = table.Column<string>(type: "TEXT", nullable: true),
                    Abbreviation = table.Column<string>(type: "TEXT", nullable: true),
                    Color = table.Column<string>(type: "TEXT", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DbCarSpec", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Teams_CarSpecId",
                table: "Teams",
                column: "CarSpecId");

            migrationBuilder.AddForeignKey(
                name: "FK_Teams_DbCarSpec_CarSpecId",
                table: "Teams",
                column: "CarSpecId",
                principalTable: "DbCarSpec",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Teams_DbCarSpec_CarSpecId",
                table: "Teams");

            migrationBuilder.DropTable(
                name: "DbCarSpec");

            migrationBuilder.DropIndex(
                name: "IX_Teams_CarSpecId",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "CarSpecId",
                table: "Teams");
        }
    }
}
