using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class MakeTeamDependentUponSeries : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "SeriesId",
                table: "Teams",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_Teams_SeriesId",
                table: "Teams",
                column: "SeriesId");

            migrationBuilder.AddForeignKey(
                name: "FK_Teams_Series_SeriesId",
                table: "Teams",
                column: "SeriesId",
                principalTable: "Series",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Teams_Series_SeriesId",
                table: "Teams");

            migrationBuilder.DropIndex(
                name: "IX_Teams_SeriesId",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "SeriesId",
                table: "Teams");
        }
    }
}
