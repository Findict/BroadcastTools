using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AdjustLinksForSeriesEntries : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Drivers_Teams_TeamId",
                table: "Drivers");

            migrationBuilder.DropPrimaryKey(
                name: "PK_DriverResults",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_DriverId",
                table: "DriverResults");

            migrationBuilder.RenameColumn(
                name: "ScoringTable",
                table: "Races",
                newName: "ScoringTableId");

            migrationBuilder.RenameColumn(
                name: "TeamId",
                table: "Drivers",
                newName: "DbTeamId");

            migrationBuilder.RenameIndex(
                name: "IX_Drivers_TeamId",
                table: "Drivers",
                newName: "IX_Drivers_DbTeamId");

            migrationBuilder.RenameColumn(
                name: "Id",
                table: "DriverResults",
                newName: "EntrySeriesId");

            migrationBuilder.AddColumn<int>(
                name: "DbScoringTableId",
                table: "Scoring",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "EntrySeriesId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "INTEGER")
                .OldAnnotation("Sqlite:Autoincrement", true);

            migrationBuilder.AddColumn<int>(
                name: "EntryDriverId",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddPrimaryKey(
                name: "PK_DriverResults",
                table: "DriverResults",
                columns: new[] { "DriverId", "RaceId" });

            migrationBuilder.CreateTable(
                name: "DbScoringTable",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Description = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DbScoringTable", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Scoring_DbScoringTableId",
                table: "Scoring",
                column: "DbScoringTableId");

            migrationBuilder.CreateIndex(
                name: "IX_Races_ScoringTableId",
                table: "Races",
                column: "ScoringTableId");

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_EntrySeriesId_EntryDriverId",
                table: "DriverResults",
                columns: new[] { "EntrySeriesId", "EntryDriverId" });

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_RaceId",
                table: "DriverResults",
                column: "RaceId");

            migrationBuilder.AddForeignKey(
                name: "FK_DriverResults_Races_RaceId",
                table: "DriverResults",
                column: "RaceId",
                principalTable: "Races",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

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

            migrationBuilder.AddForeignKey(
                name: "FK_Races_DbScoringTable_ScoringTableId",
                table: "Races",
                column: "ScoringTableId",
                principalTable: "DbScoringTable",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Scoring_DbScoringTable_DbScoringTableId",
                table: "Scoring",
                column: "DbScoringTableId",
                principalTable: "DbScoringTable",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_Races_RaceId",
                table: "DriverResults");

            migrationBuilder.DropForeignKey(
                name: "FK_DriverResults_SeriesEntry_EntrySeriesId_EntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropForeignKey(
                name: "FK_Drivers_Teams_DbTeamId",
                table: "Drivers");

            migrationBuilder.DropForeignKey(
                name: "FK_Races_DbScoringTable_ScoringTableId",
                table: "Races");

            migrationBuilder.DropForeignKey(
                name: "FK_Scoring_DbScoringTable_DbScoringTableId",
                table: "Scoring");

            migrationBuilder.DropTable(
                name: "DbScoringTable");

            migrationBuilder.DropIndex(
                name: "IX_Scoring_DbScoringTableId",
                table: "Scoring");

            migrationBuilder.DropIndex(
                name: "IX_Races_ScoringTableId",
                table: "Races");

            migrationBuilder.DropPrimaryKey(
                name: "PK_DriverResults",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_EntrySeriesId_EntryDriverId",
                table: "DriverResults");

            migrationBuilder.DropIndex(
                name: "IX_DriverResults_RaceId",
                table: "DriverResults");

            migrationBuilder.DropColumn(
                name: "DbScoringTableId",
                table: "Scoring");

            migrationBuilder.DropColumn(
                name: "EntryDriverId",
                table: "DriverResults");

            migrationBuilder.RenameColumn(
                name: "ScoringTableId",
                table: "Races",
                newName: "ScoringTable");

            migrationBuilder.RenameColumn(
                name: "DbTeamId",
                table: "Drivers",
                newName: "TeamId");

            migrationBuilder.RenameIndex(
                name: "IX_Drivers_DbTeamId",
                table: "Drivers",
                newName: "IX_Drivers_TeamId");

            migrationBuilder.RenameColumn(
                name: "EntrySeriesId",
                table: "DriverResults",
                newName: "Id");

            migrationBuilder.AlterColumn<int>(
                name: "Id",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "INTEGER")
                .Annotation("Sqlite:Autoincrement", true);

            migrationBuilder.AddPrimaryKey(
                name: "PK_DriverResults",
                table: "DriverResults",
                column: "Id");

            migrationBuilder.CreateIndex(
                name: "IX_DriverResults_DriverId",
                table: "DriverResults",
                column: "DriverId");

            migrationBuilder.AddForeignKey(
                name: "FK_Drivers_Teams_TeamId",
                table: "Drivers",
                column: "TeamId",
                principalTable: "Teams",
                principalColumn: "Id");
        }
    }
}
