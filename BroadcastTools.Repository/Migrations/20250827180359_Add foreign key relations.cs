using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class Addforeignkeyrelations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_SeriesEntry_DriverId",
                table: "SeriesEntry",
                column: "DriverId");

            migrationBuilder.CreateIndex(
                name: "IX_SeriesEntry_TeamId",
                table: "SeriesEntry",
                column: "TeamId");

            migrationBuilder.CreateIndex(
                name: "IX_Races_SeriesId",
                table: "Races",
                column: "SeriesId");

            migrationBuilder.AddForeignKey(
                name: "FK_Races_Series_SeriesId",
                table: "Races",
                column: "SeriesId",
                principalTable: "Series",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_SeriesEntry_Drivers_DriverId",
                table: "SeriesEntry",
                column: "DriverId",
                principalTable: "Drivers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_SeriesEntry_Series_SeriesId",
                table: "SeriesEntry",
                column: "SeriesId",
                principalTable: "Series",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_SeriesEntry_Teams_TeamId",
                table: "SeriesEntry",
                column: "TeamId",
                principalTable: "Teams",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Races_Series_SeriesId",
                table: "Races");

            migrationBuilder.DropForeignKey(
                name: "FK_SeriesEntry_Drivers_DriverId",
                table: "SeriesEntry");

            migrationBuilder.DropForeignKey(
                name: "FK_SeriesEntry_Series_SeriesId",
                table: "SeriesEntry");

            migrationBuilder.DropForeignKey(
                name: "FK_SeriesEntry_Teams_TeamId",
                table: "SeriesEntry");

            migrationBuilder.DropIndex(
                name: "IX_SeriesEntry_DriverId",
                table: "SeriesEntry");

            migrationBuilder.DropIndex(
                name: "IX_SeriesEntry_TeamId",
                table: "SeriesEntry");

            migrationBuilder.DropIndex(
                name: "IX_Races_SeriesId",
                table: "Races");
        }
    }
}
