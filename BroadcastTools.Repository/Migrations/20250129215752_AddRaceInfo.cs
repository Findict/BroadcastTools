using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddRaceInfo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_DriverResult",
                table: "DriverResult");

            migrationBuilder.RenameTable(
                name: "DriverResult",
                newName: "DriverResults");

            migrationBuilder.AddColumn<bool>(
                name: "HadFastestLap",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "RaceId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddPrimaryKey(
                name: "PK_DriverResults",
                table: "DriverResults",
                column: "Id");

            migrationBuilder.CreateTable(
                name: "Races",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    RoundNumber = table.Column<int>(type: "INTEGER", nullable: false),
                    Title = table.Column<string>(type: "TEXT", nullable: false),
                    Laps = table.Column<int>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Races", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_DriverId",
                table: "DriverResults",
                column: "DriverId");

            migrationBuilder.AddForeignKey(
                name: "FK_DriverResults_Drivers_DriverId",
                table: "DriverResults",
                column: "DriverId",
                principalTable: "Drivers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_Drivers_DriverId",
                table: "DriverResults");

            migrationBuilder.DropTable(
                name: "Races");

            migrationBuilder.DropPrimaryKey(
                name: "PK_DriverResults",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_DriverId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "HadFastestLap",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "RaceId",
                table: "DriverResults");

            migrationBuilder.RenameTable(
                name: "DriverResults",
                newName: "DriverResult");

            migrationBuilder.AddPrimaryKey(
                name: "PK_DriverResult",
                table: "DriverResult",
                column: "Id");
        }
    }
}
