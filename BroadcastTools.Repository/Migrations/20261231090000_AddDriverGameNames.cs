using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BroadcastTools.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddDriverGameNames : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DriverGameNames",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    DriverId = table.Column<int>(type: "INTEGER", nullable: false),
                    Name = table.Column<string>(type: "TEXT", nullable: false, collation: "NOCASE")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DriverGameNames", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DriverGameNames_Drivers_DriverId",
                        column: x => x.DriverId,
                        principalTable: "Drivers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DriverGameNames_DriverId",
                table: "DriverGameNames",
                column: "DriverId");

            migrationBuilder.CreateIndex(
                name: "IX_DriverGameNames_Name",
                table: "DriverGameNames",
                column: "Name",
                unique: true);

            // Names that only differ in capitals were never told apart in a race: the first driver got it.
            migrationBuilder.Sql("""
                INSERT OR IGNORE INTO DriverGameNames (DriverId, Name)
                SELECT Id, TRIM(GameName)
                FROM Drivers
                WHERE TRIM(COALESCE(GameName, '')) <> ''
                ORDER BY Id;
                """);

            migrationBuilder.DropColumn(
                name: "GameName",
                table: "Drivers");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "GameName",
                table: "Drivers",
                type: "TEXT",
                nullable: true);

            // There is only room for one name, so any others are lost.
            migrationBuilder.Sql("UPDATE Drivers SET GameName = (SELECT n.Name FROM DriverGameNames n WHERE n.DriverId = Drivers.Id ORDER BY n.Id LIMIT 1);");

            migrationBuilder.DropTable(
                name: "DriverGameNames");
        }
    }
}
