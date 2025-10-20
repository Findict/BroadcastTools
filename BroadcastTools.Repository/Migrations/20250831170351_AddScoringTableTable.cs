using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddScoringTableTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Races_DbScoringTable_ScoringTableId",
                table: "Races");

            migrationBuilder.DropForeignKey(
                name: "FK_Scoring_DbScoringTable_DbScoringTableId",
                table: "Scoring");

            migrationBuilder.DropIndex(
                name: "IX_Scoring_DbScoringTableId",
                table: "Scoring");

            migrationBuilder.DropPrimaryKey(
                name: "PK_DbScoringTable",
                table: "DbScoringTable");

            migrationBuilder.DropColumn(
                name: "DbScoringTableId",
                table: "Scoring");

            migrationBuilder.RenameTable(
                name: "DbScoringTable",
                newName: "ScoringTables");

            migrationBuilder.RenameColumn(
                name: "Table",
                table: "Scoring",
                newName: "TableId");

            migrationBuilder.RenameColumn(
                name: "Description",
                table: "ScoringTables",
                newName: "Name");

            migrationBuilder.AddColumn<int>(
                name: "FastestLapPoints",
                table: "ScoringTables",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddPrimaryKey(
                name: "PK_ScoringTables",
                table: "ScoringTables",
                column: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Races_ScoringTables_ScoringTableId",
                table: "Races",
                column: "ScoringTableId",
                principalTable: "ScoringTables",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Scoring_ScoringTables_TableId",
                table: "Scoring",
                column: "TableId",
                principalTable: "ScoringTables",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Races_ScoringTables_ScoringTableId",
                table: "Races");

            migrationBuilder.DropForeignKey(
                name: "FK_Scoring_ScoringTables_TableId",
                table: "Scoring");

            migrationBuilder.DropPrimaryKey(
                name: "PK_ScoringTables",
                table: "ScoringTables");

            migrationBuilder.DropColumn(
                name: "FastestLapPoints",
                table: "ScoringTables");

            migrationBuilder.RenameTable(
                name: "ScoringTables",
                newName: "DbScoringTable");

            migrationBuilder.RenameColumn(
                name: "TableId",
                table: "Scoring",
                newName: "Table");

            migrationBuilder.RenameColumn(
                name: "Name",
                table: "DbScoringTable",
                newName: "Description");

            migrationBuilder.AddColumn<int>(
                name: "DbScoringTableId",
                table: "Scoring",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddPrimaryKey(
                name: "PK_DbScoringTable",
                table: "DbScoringTable",
                column: "Id");

            migrationBuilder.CreateIndex(
                name: "IX_Scoring_DbScoringTableId",
                table: "Scoring",
                column: "DbScoringTableId");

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
    }
}
