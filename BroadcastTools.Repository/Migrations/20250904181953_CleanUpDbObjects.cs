using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class CleanUpDbObjects : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_SeriesEntry_EntrySeriesId_EntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropForeignKey(
                name: "FK_Drivers_Teams_DbTeamId",
                table: "Drivers");

            migrationBuilder.DropIndex(
                name: "IX_Drivers_DbTeamId",
                table: "Drivers");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_EntrySeriesId_EntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "DbTeamId",
                table: "Drivers");

            migrationBuilder.DropColumn(
                name: "EntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "EntrySeriesId",
                table: "DriverResults");

            migrationBuilder.AddColumn<int>(
                name: "DbSeriesEntryDriverId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DbSeriesEntrySeriesId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults",
                columns: new[] { "DbSeriesEntrySeriesId", "DbSeriesEntryDriverId" });

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_TeamId",
                table: "DriverResults",
                column: "TeamId");

            migrationBuilder.AddForeignKey(
                name: "FK_DriverResults_SeriesEntry_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults",
                columns: new[] { "DbSeriesEntrySeriesId", "DbSeriesEntryDriverId" },
                principalTable: "SeriesEntry",
                principalColumns: new[] { "SeriesId", "DriverId" });

            migrationBuilder.AddForeignKey(
                name: "FK_DriverResults_Teams_TeamId",
                table: "DriverResults",
                column: "TeamId",
                principalTable: "Teams",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_SeriesEntry_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_Teams_TeamId",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_TeamId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "DbSeriesEntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "DbSeriesEntrySeriesId",
                table: "DriverResults");

            migrationBuilder.AddColumn<int>(
                name: "DbTeamId",
                table: "Drivers",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "EntryDriverId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "EntrySeriesId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_Drivers_DbTeamId",
                table: "Drivers",
                column: "DbTeamId");

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_EntrySeriesId_EntryDriverId",
                table: "DriverResults",
                columns: new[] { "EntrySeriesId", "EntryDriverId" });

            migrationBuilder.AddForeignKey(
                name: "FK_DriverResults_SeriesEntry_EntrySeriesId_EntryDriverId",
                table: "DriverResults",
                columns: new[] { "EntrySeriesId", "EntryDriverId" },
                principalTable: "SeriesEntry",
                principalColumns: new[] { "SeriesId", "DriverId" },
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Drivers_Teams_DbTeamId",
                table: "Drivers",
                column: "DbTeamId",
                principalTable: "Teams",
                principalColumn: "Id");
        }
    }
}
