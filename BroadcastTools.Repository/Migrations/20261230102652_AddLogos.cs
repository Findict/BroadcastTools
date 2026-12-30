using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddLogos : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "LogoId",
                table: "Teams",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Logos",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Name = table.Column<string>(type: "TEXT", nullable: false),
                    Description = table.Column<string>(type: "TEXT", nullable: true),
                    Version = table.Column<string>(type: "TEXT", nullable: false),
                    Image = table.Column<byte[]>(type: "BLOB", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Logos", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Teams_LogoId",
                table: "Teams",
                column: "LogoId");

            migrationBuilder.CreateIndex(
                name: "IX_Logos_Version",
                table: "Logos",
                column: "Version",
                unique: true);

            // Teams with the same image get the same logo, named after the first of them.
            migrationBuilder.Sql("""
                INSERT INTO Logos (Name, Version, Image)
                SELECT COALESCE(t.Name, 'Team ' || t.Id), t.LogoVersion, l.Image
                FROM TeamLogos l
                JOIN Teams t ON t.Id = l.TeamId
                WHERE t.Id IN (
                    SELECT MIN(t2.Id)
                    FROM TeamLogos l2
                    JOIN Teams t2 ON t2.Id = l2.TeamId
                    WHERE t2.LogoVersion IS NOT NULL
                    GROUP BY t2.LogoVersion)
                ORDER BY t.Id;
                """);

            migrationBuilder.Sql("UPDATE Teams SET LogoId = (SELECT l.Id FROM Logos l WHERE l.Version = Teams.LogoVersion);");

            migrationBuilder.DropTable(
                name: "TeamLogos");

            migrationBuilder.DropColumn(
                name: "LogoVersion",
                table: "Teams");

            migrationBuilder.AddForeignKey(
                name: "FK_Teams_Logos_LogoId",
                table: "Teams",
                column: "LogoId",
                principalTable: "Logos",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "LogoVersion",
                table: "Teams",
                type: "TEXT",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "TeamLogos",
                columns: table => new
                {
                    TeamId = table.Column<int>(type: "INTEGER", nullable: false),
                    Image = table.Column<byte[]>(type: "BLOB", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamLogos", x => x.TeamId);
                    table.ForeignKey(
                        name: "FK_TeamLogos_Teams_TeamId",
                        column: x => x.TeamId,
                        principalTable: "Teams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.Sql("UPDATE Teams SET LogoVersion = (SELECT l.Version FROM Logos l WHERE l.Id = Teams.LogoId);");

            migrationBuilder.Sql("INSERT INTO TeamLogos (TeamId, Image) SELECT t.Id, l.Image FROM Teams t JOIN Logos l ON l.Id = t.LogoId;");

            migrationBuilder.DropForeignKey(
                name: "FK_Teams_Logos_LogoId",
                table: "Teams");

            migrationBuilder.DropTable(
                name: "Logos");

            migrationBuilder.DropIndex(
                name: "IX_Teams_LogoId",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "LogoId",
                table: "Teams");
        }
    }
}
