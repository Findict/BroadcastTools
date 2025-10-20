using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class CleanUpPassTwo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_SeriesEntry_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "DbSeriesEntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "DbSeriesEntrySeriesId",
                table: "DriverResults");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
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

            migrationBuilder.AddForeignKey(
                name: "FK_DriverResults_SeriesEntry_DbSeriesEntrySeriesId_DbSeriesEntryDriverId",
                table: "DriverResults",
                columns: new[] { "DbSeriesEntrySeriesId", "DbSeriesEntryDriverId" },
                principalTable: "SeriesEntry",
                principalColumns: new[] { "SeriesId", "DriverId" });
        }
    }
}
