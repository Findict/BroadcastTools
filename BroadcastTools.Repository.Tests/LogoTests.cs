using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Tests;

public class LogoTests
{
    [Fact]
    public async Task Teams_share_a_logo_and_all_get_its_new_image()
    {
        using var series = new SeriesFixture(races: 1);
        var logos = new LogoProcessor(series.Context);
        var id = await AddToTeams(series, logos, 1, 2);
        var before = (await series.Load()).Teams.Single(t => t.Id == 1).LogoVersion;

        await logos.EditLogo(new EditLogoModel { Id = id, Name = "New", Description = "Since 2006", Image = [4, 5] });

        var details = await series.Load();
        var versions = details.Teams.Where(t => t.Id <= 2).Select(t => t.LogoVersion).Distinct();
        Assert.NotEqual(before, Assert.Single(versions));
        Assert.Equal(id, details.Participants.Single(p => p.DriverId == 2).Team!.LogoId);
        Assert.NotNull(details.Participants.Single(p => p.DriverId == 2).Team!.LogoVersion);
        Assert.Null(details.Teams.Single(t => t.Id == 3).LogoVersion);
        Assert.Equal([4, 5], await logos.GetImage(id));

        var logo = Assert.Single(await logos.GetLogos());
        Assert.Equal(("New", "Since 2006"), (logo.Name, logo.Description));
        Assert.Equal(["Team 1", "Team 2"], logo.Teams.Select(t => t.Name).Order());
    }

    [Fact]
    public async Task Renaming_a_logo_keeps_its_image()
    {
        using var series = new SeriesFixture(races: 0);
        var logos = new LogoProcessor(series.Context);
        var id = await AddToTeams(series, logos, 1);
        var before = (await logos.GetLogos()).Single().Version;

        await logos.EditLogo(new EditLogoModel { Id = id, Name = "Renamed" });

        Assert.Equal(before, (await logos.GetLogos()).Single().Version);
        Assert.Equal([1, 2, 3], await logos.GetImage(id));
    }

    [Fact]
    public async Task The_same_image_is_found_and_not_stored_twice()
    {
        using var series = new SeriesFixture(races: 0);
        var logos = new LogoProcessor(series.Context);
        var id = await AddToTeams(series, logos, 1);

        Assert.Equal(id, (await logos.FindByImage([1, 2, 3]))?.Id);
        Assert.Null(await logos.FindByImage([1, 2]));
        await Assert.ThrowsAsync<DbUpdateException>(() => logos.AddLogo(new CreateLogoModel { Name = "Copy", Image = [1, 2, 3] }));
        Assert.Single(await logos.GetLogos());
    }

    [Fact]
    public async Task Deleting_a_logo_keeps_its_teams()
    {
        using var series = new SeriesFixture(races: 0);
        var logos = new LogoProcessor(series.Context);
        var id = await AddToTeams(series, logos, 1, 2);

        await logos.DeleteLogo(id);

        Assert.Empty(await logos.GetLogos());
        Assert.Null(await logos.GetImage(id));
        Assert.All((await series.Load()).Teams, t => Assert.Null(t.LogoId));
        Assert.Equal(4, (await series.Load()).Teams.Count);
    }

    [Fact]
    public async Task A_series_has_a_logo_of_its_own_and_continues_without_when_it_is_deleted()
    {
        using var series = new SeriesFixture(races: 1);
        var logos = new LogoProcessor(series.Context);
        var id = await AddToTeams(series, logos);

        await new SeriesProcessor(series.Context).EditSeries(new EditSeriesModel { Id = SeriesFixture.SeriesId, Title = "Test", ShortName = "T", LogoId = id });

        var logo = Assert.Single(await logos.GetLogos());
        Assert.True(logo.IsUsed);
        Assert.Equal(["T"], logo.Series);
        Assert.Equal((id, logo.Version), ((await series.Load()).LogoId, (await series.Load()).LogoVersion));

        await logos.DeleteLogo(id);

        Assert.Null((await series.Load()).LogoVersion);
    }

    [Fact]
    public async Task Only_series_without_a_logo_get_the_one_for_all()
    {
        using var series = new SeriesFixture(races: 0);
        var logos = new LogoProcessor(series.Context);
        var id = await AddToTeams(series, logos);
        var other = await logos.AddLogo(new CreateLogoModel { Name = "Other", Image = [7] });

        await logos.SetForAllSeries(id);
        Assert.Equal(id, (await series.Load()).LogoId);

        await logos.SetForAllSeries(other);
        Assert.Equal(id, (await series.Load()).LogoId);
    }

    [Fact]
    public async Task Deleting_a_team_keeps_its_logo()
    {
        using var series = new SeriesFixture(races: 0);
        var logos = new LogoProcessor(series.Context);
        await AddToTeams(series, logos, 1, 2);

        await new TeamProcessor(series.Context).DeleteTeam(1);

        Assert.Equal("Team 2", Assert.Single(Assert.Single(await logos.GetLogos()).Teams).Name);
    }

    [Fact]
    public async Task Logos_stored_per_team_are_merged_when_migrating_and_restored_when_undone()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        await using var db = new DriverInfoDbContext(new DbContextOptionsBuilder<DriverInfoDbContext>().UseSqlite(connection).Options);

        await db.Database.MigrateAsync("AddDriverGameName");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO Series (Id, Title, ShortName, DroppedRaces) VALUES (1, 'Test', 'T', 0);
            INSERT INTO Teams (Id, SeriesId, Name, LogoVersion) VALUES (1, 1, 'Ferrari', 'A'), (2, 1, 'Scuderia Ferrari', 'A'), (3, 1, 'Williams', 'B'), (4, 1, 'Lotus', NULL);
            INSERT INTO TeamLogos (TeamId, Image) VALUES (1, x'01'), (2, x'01'), (3, x'02');
            """);

        await db.Database.MigrateAsync();

        var logos = await new LogoProcessor(db).GetLogos();
        Assert.Equal(["Ferrari", "Williams"], logos.Select(l => l.Name));
        Assert.Equal(["Ferrari", "Scuderia Ferrari"], logos[0].Teams.Select(t => t.Name).Order());
        Assert.Equal([2], await new LogoProcessor(db).GetImage(logos[1].Id));
        Assert.Null((await new TeamProcessor(db).GetTeam(4))!.LogoId);

        await db.Database.MigrateAsync("AddDriverGameName");

        using var command = connection.CreateCommand();
        command.CommandText = "SELECT group_concat(t.Id || t.LogoVersion || hex(l.Image)) FROM Teams t JOIN TeamLogos l ON l.TeamId = t.Id";
        Assert.Equal("1A01,2A01,3B02", command.ExecuteScalar());
    }

    private static async Task<int> AddToTeams(SeriesFixture series, LogoProcessor logos, params int[] teamIds)
    {
        var id = await logos.AddLogo(new CreateLogoModel { Name = "Logo", Image = [1, 2, 3] });

        foreach (var teamId in teamIds) await new TeamProcessor(series.Context).SetLogo(teamId, id);

        return id;
    }
}
