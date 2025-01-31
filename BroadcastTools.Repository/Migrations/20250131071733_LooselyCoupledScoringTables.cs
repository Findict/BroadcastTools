using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class LooselyCoupledScoringTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_Scoring",
                table: "Scoring");

            migrationBuilder.RenameColumn(
                name: "Id",
                table: "Scoring",
                newName: "Table");

            migrationBuilder.AlterColumn<int>(
                name: "Table",
                table: "Scoring",
                type: "INTEGER",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "INTEGER")
                .OldAnnotation("Sqlite:Autoincrement", true);

            migrationBuilder.AddColumn<int>(
                name: "ScoringTable",
                table: "Races",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AlterColumn<int>(
                name: "Position",
                table: "DriverResults",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "INTEGER",
                oldNullable: true);

            migrationBuilder.AddPrimaryKey(
                name: "PK_Scoring",
                table: "Scoring",
                columns: new[] { "Table", "Position" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_Scoring",
                table: "Scoring");

            migrationBuilder.DropColumn(
                name: "ScoringTable",
                table: "Races");

            migrationBuilder.RenameColumn(
                name: "Table",
                table: "Scoring",
                newName: "Id");

            migrationBuilder.AlterColumn<int>(
                name: "Id",
                table: "Scoring",
                type: "INTEGER",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "INTEGER")
                .Annotation("Sqlite:Autoincrement", true);

            migrationBuilder.AlterColumn<int>(
                name: "Position",
                table: "DriverResults",
                type: "INTEGER",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "INTEGER");

            migrationBuilder.AddPrimaryKey(
                name: "PK_Scoring",
                table: "Scoring",
                column: "Id");
        }
    }
}
