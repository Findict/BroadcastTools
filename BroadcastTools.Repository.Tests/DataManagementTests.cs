using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace BroadcastTools.Repository.Tests;

public class DataManagementTests
{
    private const int Table = 1;

    [Fact]
    public async Task Changing_a_scoring_table_changes_standings_and_supports_more_or_fewer_positions()
    {
        using var series = new SeriesFixture(races: 1);
        await series.Submit(1, [1, 2, 3, 4], fastestLap: 2);
        var tables = new ScoringTableProcessor(series.Context);

        await tables.UpdateScoringTable(new EditScoringTableModel { Id = Table, Name = "New", FastestLapPoints = 5, Points = [100, 50] });
        Assert.Equal([100, 55, 0, 0], (await series.Load()).Participants.Select(p => p.Points));

        await tables.UpdateScoringTable(new EditScoringTableModel { Id = Table, Name = "New", FastestLapPoints = 0, Points = [9, 8, 7, 6, 5] });
        Assert.Equal([9, 8, 7, 6], (await series.Load()).Participants.Select(p => p.Points));

        var saved = await tables.GetScoringTable(Table);
        Assert.Equal("New", saved.Name);
        Assert.Equal([9, 8, 7, 6, 5], saved.Scorings.OrderBy(s => s.Key).Select(s => s.Value));
    }

    [Fact]
    public async Task A_new_scoring_table_leaves_existing_standings_alone()
    {
        using var series = new SeriesFixture(races: 1);
        await series.Submit(1, [1, 2, 3, 4]);
        var tables = new ScoringTableProcessor(series.Context);

        await tables.CreateScoringTable(new CreateScoringTableModel { Name = "Copy", FastestLapPoints = 2, Points = [1, 1] });

        Assert.Equal([10, 6, 4, 3], (await series.Load()).Participants.Select(p => p.Points));
        var copy = (await tables.GetScoringTables()).Single(t => t.Name == "Copy");
        Assert.Equal(2, (await tables.GetScoringTable(copy.Id)).FastestLapPoints);
    }

    [Fact]
    public async Task Usage_of_a_scoring_table_only_mentions_races_with_results()
    {
        using var series = new SeriesFixture(races: 3);
        await series.Submit(1, [1, 2]);

        var usage = await new ScoringTableProcessor(series.Context).GetUsage(Table);

        Assert.Equal(3, usage.Races);
        Assert.Equal(1, usage.RacesWithResults);
        Assert.Equal(["Test"], usage.SeriesWithResults);
    }

    [Fact]
    public async Task Changes_made_in_another_browser_tab_are_picked_up()
    {
        using var series = new SeriesFixture(races: 1);
        await series.Submit(1, [1, 2, 3, 4]);
        await using var otherTab = series.CreateContext();
        var otherTabSeries = new SeriesProcessor(otherTab);
        Assert.Equal(10, (await otherTabSeries.GetSerieAsync(SeriesFixture.SeriesId)).Participants[0].Points);

        await new ScoringTableProcessor(series.Context).UpdateScoringTable(new EditScoringTableModel { Id = Table, Name = "New", Points = [50] });
        await new TeamProcessor(series.Context).DeleteTeam(4);

        var details = await otherTabSeries.GetSerieAsync(SeriesFixture.SeriesId);
        Assert.Equal(50, details.Participants[0].Points);
        Assert.Equal(3, details.Teams.Count);
    }

    [Fact]
    public async Task Deleting_a_driver_removes_their_results_only()
    {
        using var series = new SeriesFixture(races: 1);
        await series.Submit(1, [1, 2, 3, 4]);

        Assert.Equal(1, await Results(series).CountResults(driverId: 1));
        await new DriverProcessor(series.Context).DeleteDriver(1);

        var details = await series.Load();
        Assert.Equal([2, 3, 4], details.Participants.Select(p => p.DriverId));
        Assert.Equal([6, 4, 3], details.Participants.Select(p => p.Points));
        Assert.Equal(0, await Results(series).CountResults(driverId: 1));
    }

    [Fact]
    public async Task Deleting_a_team_keeps_its_drivers_and_their_points()
    {
        using var series = new SeriesFixture(races: 1);
        await series.Submit(1, [1, 2, 3, 4]);
        var teams = new TeamProcessor(series.Context);
        await teams.SetLogo(1, [1, 2, 3]);

        await teams.DeleteTeam(1);

        var details = await series.Load();
        Assert.Equal([2, 3, 4], details.Teams.Select(t => t.Id).Order());
        Assert.Null(details.Participants[0].Team);
        Assert.Equal(10, details.Participants[0].Points);
        Assert.Null(await teams.GetLogo(1));
    }

    [Fact]
    public async Task Deleting_a_race_removes_its_points()
    {
        using var series = new SeriesFixture(races: 2);
        await series.Submit(1, [1, 2, 3, 4]);
        await series.Submit(2, [2, 1, 3, 4]);

        await new SeriesProcessor(series.Context).DeleteRace(2);

        var details = await series.Load();
        Assert.Equal([1], details.Races.Select(r => r.Id));
        Assert.Equal([10, 6, 4, 3], details.Participants.Select(p => p.Points));
    }

    [Fact]
    public async Task A_driver_removed_from_a_series_gets_their_points_back_when_added_again()
    {
        using var series = new SeriesFixture(races: 1);
        await series.Submit(1, [1, 2, 3, 4]);
        var processor = new SeriesProcessor(series.Context);

        await processor.RemoveDriverFromSeries(SeriesFixture.SeriesId, 1);
        Assert.Equal([2, 3, 4], (await series.Load()).Participants.Select(p => p.DriverId));

        await processor.AddDriverToSeries(new CreateSeriesDriverModel { SeriesId = SeriesFixture.SeriesId, DriverId = 1, TeamId = 1, DriverNumber = 1 });
        Assert.Equal(10, (await series.Load()).Participants[0].Points);
    }

    [Fact]
    public async Task The_team_of_a_series_driver_is_known_when_editing()
    {
        using var series = new SeriesFixture(races: 0);

        Assert.Equal(2, (await new SeriesProcessor(series.Context).GetSeriesDriver(SeriesFixture.SeriesId, 2)).TeamId);
    }

    [Fact]
    public async Task A_logo_can_be_set_replaced_and_removed()
    {
        using var series = new SeriesFixture(races: 0);
        var teams = new TeamProcessor(series.Context);

        await teams.SetLogo(1, [1, 2, 3]);
        var first = (await teams.GetTeam(1))!.LogoVersion;
        await teams.SetLogo(1, [4, 5]);
        var second = (await teams.GetTeam(1))!.LogoVersion;

        Assert.NotNull(first);
        Assert.NotEqual(first, second);
        Assert.Equal([4, 5], await teams.GetLogo(1));

        await teams.SetLogo(1, null);
        Assert.Null((await teams.GetTeam(1))!.LogoVersion);
        Assert.Null(await teams.GetLogo(1));
    }

    [Fact]
    public async Task A_failed_change_does_not_block_later_ones()
    {
        using var series = new SeriesFixture(races: 0);
        var processor = new SeriesProcessor(series.Context);
        var duplicate = new CreateSeriesDriverModel { SeriesId = SeriesFixture.SeriesId, DriverId = 1, DriverNumber = 1 };

        await Assert.ThrowsAnyAsync<DbUpdateException>(() => processor.AddDriverToSeries(duplicate));

        Assert.True(await processor.EditSeriesDriver(new EditSeriesDriverModel { SeriesId = SeriesFixture.SeriesId, DriverId = 1, TeamId = 2, DriverNumber = 7 }));
    }

    [Fact]
    public void An_existing_database_is_backed_up_before_migrating_and_only_then()
    {
        var folder = Directory.CreateTempSubdirectory("broadcast-tools-test-");

        try
        {
            var connectionString = $"Data Source={Path.Combine(folder.FullName, "Test.db")};Pooling=false";
            using var db = new DriverInfoDbContext(new DbContextOptionsBuilder<DriverInfoDbContext>().UseSqlite(connectionString).Options);
            var backups = Path.Combine(folder.FullName, "Backups");

            // An older version of the app, with data in it.
            db.Database.Migrate("20261115100050_AddDroppedRoundsSupport");
            db.Database.ExecuteSqlRaw("INSERT INTO Drivers (Name) VALUES ('Kept')");
            Assert.False(Directory.Exists(backups));

            Assert.NotEmpty(DatabaseMigrator.BackUpAndMigrate(db));

            using (var backup = new SqliteConnection($"Data Source={Directory.GetFiles(backups).Single()};Pooling=false"))
            {
                backup.Open();
                using var command = backup.CreateCommand();
                command.CommandText = "SELECT (SELECT Name FROM Drivers) || (SELECT COUNT(*) FROM sqlite_master WHERE name = 'TeamLogos')";
                Assert.Equal("Kept0", command.ExecuteScalar());
            }

            // Nothing left to migrate, so no new backup.
            Assert.Empty(DatabaseMigrator.BackUpAndMigrate(db));
            Assert.Single(Directory.GetFiles(backups));
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    [Fact]
    public async Task Results_can_still_be_submitted_after_a_driver_and_a_team_were_deleted()
    {
        using var series = new SeriesFixture(races: 1);
        await new DriverProcessor(series.Context).DeleteDriver(1);
        await new TeamProcessor(series.Context).DeleteTeam(2);

        Assert.True(await series.Submit(1, [1, 2, 3, 4]));

        var details = await series.Load();
        Assert.Equal([2, 3, 4], details.Participants.Select(p => p.DriverId));
        Assert.Equal([6, 4, 3], details.Participants.Select(p => p.Points));
        Assert.Null(details.Participants[0].Results.Single().TeamId);
    }

    [Fact]
    public async Task Submitting_the_same_results_again_is_not_a_failure()
    {
        using var series = new SeriesFixture(races: 1);

        Assert.True(await series.Submit(1, [1, 2, 3, 4]));
        Assert.True(await series.Submit(1, [1, 2, 3, 4]));
    }

    [Fact]
    public async Task Results_of_a_deleted_race_are_refused()
    {
        using var series = new SeriesFixture(races: 1);
        await new SeriesProcessor(series.Context).DeleteRace(1);

        Assert.False(await series.Submit(1, [1, 2, 3, 4]));
    }

    private static ResultProcessor Results(SeriesFixture series) => new(series.Context, new DriverProcessor(series.Context));
}
