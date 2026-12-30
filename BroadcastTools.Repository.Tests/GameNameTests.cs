using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Tests;

public class GameNameTests
{
    /// <summary>The names in the game of every driver, separated by commas.</summary>
    private static async Task<string?[]> GameNames(SeriesFixture fixture)
    {
        await using var db = fixture.CreateContext();
        return (await new DriverProcessor(db).GetDrivers()).OrderBy(d => d.Id).Select(d => d.GameNames.Count == 0 ? null : string.Join(",", d.GameNames)).ToArray();
    }

    [Fact]
    public async Task LinkingAName_TakesItFromWhoeverHadIt()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);

        await processor.LinkGameName(1, "Racer_[TAG] ");
        Assert.Equal(["Racer_[TAG]", null, null, null], await GameNames(fixture));

        await processor.LinkGameName(2, "Racer_[TAG]");
        Assert.Equal([null, "Racer_[TAG]", null, null], await GameNames(fixture));

        // Linking the same name again changes nothing.
        await processor.LinkGameName(2, "Racer_[TAG]");
        Assert.Equal([null, "Racer_[TAG]", null, null], await GameNames(fixture));
    }

    [Fact]
    public async Task EditingADriver_KeepsChangesOrRemovesTheName()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.LinkGameName(1, "Racer");

        await processor.UpdateDriver(new EditDriverModel { Id = 1, Name = "New name" });
        Assert.Equal("Racer", (await GameNames(fixture))[0]);

        await processor.UpdateDriver(new EditDriverModel { Id = 3, GameNames = ["Racer"] });
        Assert.Equal([null, null, "Racer", null], await GameNames(fixture));

        await processor.UpdateDriver(new EditDriverModel { Id = 3, GameNames = [] });
        Assert.Null((await GameNames(fixture))[2]);
    }

    [Fact]
    public async Task ADriver_CanHaveSeveralNames()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);

        await processor.LinkGameName(1, "Racer");
        await processor.LinkGameName(1, "[TAG] Racer");
        await processor.LinkGameName(1, "Another");
        Assert.Equal(["Racer,[TAG] Racer,Another", null, null, null], await GameNames(fixture));
        Assert.Equal(["Racer", "[TAG] Racer", "Another"], (await processor.GetDriver(1))!.GameNames);
        Assert.Equal(["Racer", "[TAG] Racer", "Another"], (await processor.GetDriverOverviews()).Single(d => d.Id == 1).GameNames);

        // Only the name that is linked to someone else is lost.
        await processor.LinkGameName(2, "[TAG] Racer");
        Assert.Equal(["Racer,Another", "[TAG] Racer", null, null], await GameNames(fixture));
    }

    [Fact]
    public async Task EditingADriver_ReplacesAllNames()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.UpdateDriver(new EditDriverModel { Id = 1, GameNames = ["One", " Two ", "", "two"] });
        await processor.LinkGameName(2, "Three");
        Assert.Equal(["One,Two", "Three", null, null], await GameNames(fixture));

        await processor.UpdateDriver(new EditDriverModel { Id = 1, GameNames = ["Two", "Three", "Four"] });

        Assert.Equal([null, null, null], (await GameNames(fixture))[1..]);
        Assert.Equal(["Four", "Three", "Two"], (await processor.GetDriver(1))!.GameNames.Order());
    }

    [Fact]
    public async Task Names_AreTheSameWhateverTheCapitals()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.LinkGameName(1, "racer");

        await processor.LinkGameName(2, "RACER");
        Assert.Equal([null, "RACER", null, null], await GameNames(fixture));

        // Also when only the capitals change.
        await processor.UpdateDriver(new EditDriverModel { Id = 2, GameNames = ["Racer"] });
        Assert.Equal([null, "Racer", null, null], await GameNames(fixture));
        Assert.True((await processor.GetDriver(2))!.HasGameName("rAcEr"));
    }

    [Fact]
    public async Task DeletingADriver_FreesTheirNames()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.LinkGameName(1, "Racer");

        await processor.DeleteDriver(1);
        await processor.LinkGameName(2, "Racer");

        Assert.Equal(["Racer", null, null], await GameNames(fixture));
    }

    [Fact]
    public async Task Names_AreKeptWhenMigratingAndRestoredWhenUndone()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        await using var db = new DriverInfoDbContext(new DbContextOptionsBuilder<DriverInfoDbContext>().UseSqlite(connection).Options);

        await db.Database.MigrateAsync("AddDriverNickname");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO Series (Id, Title, DroppedRaces) VALUES (1, 'Test', 0);
            INSERT INTO Races (Id, SeriesId, Title) VALUES (1, 1, 'Race');
            INSERT INTO Drivers (Id, Name, Nickname, GameName) VALUES (1, 'A', 'Ace', 'Racer'), (2, 'B', NULL, 'RACER'), (3, 'C', NULL, NULL), (4, 'D', NULL, ' '), (5, 'E', NULL, 'Other ');
            INSERT INTO SeriesEntry (SeriesId, DriverId) VALUES (1, 1);
            INSERT INTO DriverResults (DriverId, RaceId, Position, Status, HadFastestLap) VALUES (1, 1, 1, 'Finished', 0);
            """);

        await db.Database.MigrateAsync();

        var processor = new DriverProcessor(db);
        var drivers = (await processor.GetDriverOverviews()).OrderBy(d => d.Id).ToList();
        Assert.Equal(["Racer", "", "", "", "Other"], drivers.Select(d => string.Join(",", d.GameNames)));
        Assert.Equal(("Ace", 1, 1), (drivers[0].Nickname, drivers[0].Races, drivers[0].Series.Count));

        await processor.LinkGameName(1, "Second");
        await db.Database.MigrateAsync("AddDriverNickname");

        using var command = connection.CreateCommand();
        command.CommandText = "SELECT group_concat(Id || COALESCE(GameName, '-')) || (SELECT COUNT(*) FROM DriverResults) FROM Drivers";
        Assert.Equal("1Racer,2-,3-,4-,5Other1", command.ExecuteScalar());
    }

    [Fact]
    public async Task EditingADriver_KeepsOrRemovesTheFlag()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);

        await processor.UpdateDriver(new EditDriverModel { Id = 1, FlagCode = "nl" });
        await processor.UpdateDriver(new EditDriverModel { Id = 1, Name = "New name" });
        Assert.Equal("nl", (await processor.GetDriver(1)).FlagCode);

        await processor.UpdateDriver(new EditDriverModel { Id = 1, FlagCode = "" });
        Assert.Null((await processor.GetDriver(1)).FlagCode);
    }

    [Fact]
    public async Task AddingADriver_CanLinkRightAway()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.LinkGameName(1, "Racer");

        await processor.AddDriver(new CreateDriverModel { Name = "Newcomer", GameNames = ["Racer"] });

        Assert.Equal([null, null, null, null, "Racer"], await GameNames(fixture));
    }

    [Fact]
    public async Task AddingADriverToASeries_SavesBothAtOnce()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);

        await processor.AddDriver(new CreateDriverModel { Name = "Newcomer", FlagCode = "nl", GameNames = ["Racer"], SeriesId = SeriesFixture.SeriesId, TeamId = 2, DriverNumber = 77 });
        await processor.AddDriver(new CreateDriverModel { Name = "Reserve", SeriesId = SeriesFixture.SeriesId });

        var participants = (await fixture.Load()).Participants;
        var newcomer = participants.Single(p => p.Name == "Newcomer");
        var reserve = participants.Single(p => p.Name == "Reserve");

        Assert.Equal(6, participants.Count);
        Assert.Equal((77, "Team 2", "nl"), (newcomer.DriverNumber, newcomer.Team?.Name, newcomer.FlagCode));
        Assert.Null(reserve.Team);
        Assert.Null(reserve.DriverNumber);
    }

    [Fact]
    public async Task AddingADriverToAMissingSeries_AddsNobody()
    {
        using var fixture = new SeriesFixture(races: 1);

        await using (var db = fixture.CreateContext())
        {
            await Assert.ThrowsAnyAsync<Exception>(() => new DriverProcessor(db).AddDriver(new CreateDriverModel { Name = "Newcomer", SeriesId = 99 }));
        }

        Assert.Equal(4, (await GameNames(fixture)).Length);
    }
}
