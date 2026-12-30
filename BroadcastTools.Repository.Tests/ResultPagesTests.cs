using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;

namespace BroadcastTools.Repository.Tests;

/// <summary>What the pages of a driver, a race and a series show.</summary>
public class ResultPagesTests
{
    private static ResultProcessor Results(SeriesFixture fixture) => new(fixture.Context, new DriverProcessor(fixture.Context));

    [Fact]
    public async Task RaceResults_AreInOrderWithPointsTeamAndNumber()
    {
        using var fixture = new SeriesFixture(races: 2);
        await fixture.Submit(1, [3, 1, 2, 4], fastestLap: 1);
        await fixture.Submit(2, [4, 3, 2, 1]);

        var results = await Results(fixture).GetResults(raceId: 1);

        Assert.Equal([3, 1, 2, 4], results.Select(r => r.Driver.Id));
        Assert.Equal([10, 7, 4, 3], results.Select(r => r.Result.Points));
        Assert.Equal(["Team 3", "Team 1", "Team 2", "Team 4"], results.Select(r => r.Team?.Name));
        Assert.Equal([3, 1, 2, 4], results.Select(r => r.DriverNumber));
        Assert.All(results, r => Assert.Equal((1, SeriesFixture.SeriesId), (r.Race.Id, r.Race.SeriesId)));
    }

    [Fact]
    public async Task DriverResults_KeepRacesOfASeriesTheyLeft()
    {
        using var fixture = new SeriesFixture(races: 2);
        await fixture.Submit(1, [1, 2, 3, 4]);
        await fixture.Submit(2, [2, 1, 3, 4]);

        using (var db = fixture.CreateContext())
        {
            db.SeriesEntry.Remove(db.SeriesEntry.Single(e => e.DriverId == 1));
            db.SaveChanges();
        }

        var results = await Results(fixture).GetResults(driverId: 1);

        Assert.Equal([(1, 1), (2, 2)], results.Select(r => (r.Race.Id, r.Result.Position)));
        Assert.All(results, r => Assert.Null(r.DriverNumber));
        Assert.Equal([SeriesFixture.SeriesId], await new DriverProcessor(fixture.Context).GetSeriesIds(1));
    }

    [Fact]
    public async Task DriverSeries_StartWithTheLatest()
    {
        using var fixture = new SeriesFixture(races: 1);

        using (var db = fixture.CreateContext())
        {
            db.Races.Single().StartTime = new DateTime(2025, 1, 5);
            db.Series.Add(new DbSeries { Id = 2, Title = "Newer", Races = [new DbRace { Id = 9, Title = "Race", StartTime = new DateTime(2026, 1, 4) }] });
            db.Series.Add(new DbSeries { Id = 3, Title = "Someone else's" });
            db.SeriesEntry.Add(new DbSeriesEntry { SeriesId = 2, DriverId = 1 });
            db.SaveChanges();
        }

        Assert.Equal([2, 1], await new DriverProcessor(fixture.Context).GetSeriesIds(1));
        Assert.Equal([1], await new DriverProcessor(fixture.Context).GetSeriesIds(2));
    }

    [Fact]
    public async Task DriverOverview_CountsSeasonsWithARace()
    {
        using var fixture = new SeriesFixture(races: 2);
        fixture.AddResult(1, driverId: 1, position: 1);
        fixture.AddResult(2, driverId: 1, position: 2);

        var overviews = await new DriverProcessor(fixture.Context).GetDriverOverviews();

        Assert.Equal([1, 0, 0, 0], overviews.OrderBy(d => d.Id).Select(d => d.Seasons));
    }

    [Fact]
    public async Task MissingSeries_GivesNothing()
    {
        using var fixture = new SeriesFixture(races: 1);

        Assert.Null(await new SeriesProcessor(fixture.Context).GetSerieAsync(99));
    }

    [Fact]
    public async Task Nickname_IsKeptUnlessChangedOrEmptied()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.AddDriver(new CreateDriverModel { Name = "Newcomer", Nickname = " The Bullet " });
        var id = (await processor.GetDrivers()).Single(d => d.Name == "Newcomer").Id;

        await processor.UpdateDriver(new EditDriverModel { Id = id, Name = "New name" });
        Assert.Equal("The Bullet", (await processor.GetDriver(id))!.Nickname);

        await processor.UpdateDriver(new EditDriverModel { Id = id, Nickname = "" });
        Assert.Null((await processor.GetDriver(id))!.Nickname);
    }
}
