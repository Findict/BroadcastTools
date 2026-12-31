using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors;

namespace BroadcastTools.Repository.Tests;

public class StandingsTests
{
    private static SerieDriver Driver(SerieDetails series, int id) => series.Participants.Single(p => p.DriverId == id);

    [Fact]
    public async Task DroppedRaces_CountsBestResults_NotFirstResults()
    {
        using var fixture = new SeriesFixture(races: 3, droppedRaces: 1);
        await fixture.Submit(1, [2, 3, 4, 1]);
        await fixture.Submit(2, [1, 2, 3, 4]);
        await fixture.Submit(3, [1, 2, 3, 4]);

        var series = await fixture.Load();

        Assert.Equal(20, Driver(series, 1).Points);
        Assert.Equal(3, Driver(series, 1).DroppedPoints);
        Assert.Equal(1, Driver(series, 1).Position);
        Assert.Equal(16, Driver(series, 2).Points);
        Assert.Equal(2, Driver(series, 2).Position);
    }

    [Fact]
    public async Task DroppedRaces_MissedRaceUsesUpTheDrop()
    {
        using var fixture = new SeriesFixture(races: 3, droppedRaces: 1);
        await fixture.Submit(1, [2, 3, 4]);
        await fixture.Submit(2, [2, 1, 3, 4]);
        await fixture.Submit(3, [1, 2, 3, 4]);

        var driver = Driver(await fixture.Load(), 1);

        Assert.Equal(16, driver.Points);
        Assert.Equal(0, driver.DroppedPoints);
    }

    [Fact]
    public async Task Countback_MoreWinsRanksFirst_ForDriversAndTeams()
    {
        using var fixture = new SeriesFixture(races: 5);

        // Driver 1: two wins (20 points). Driver 2: five third places (20 points).
        for (var race = 1; race <= 2; race++) fixture.AddResult(race, driverId: 1, position: 1);
        for (var race = 1; race <= 5; race++) fixture.AddResult(race, driverId: 2, position: 3);

        var series = await fixture.Load();

        Assert.Equal(Driver(series, 1).Points, Driver(series, 2).Points);
        Assert.Equal(1, Driver(series, 1).Position);
        Assert.Equal(2, Driver(series, 2).Position);
        Assert.Equal(1, series.Teams.Single(t => t.Id == 1).Position);
        Assert.Equal(2, series.Teams.Single(t => t.Id == 2).Position);
    }

    [Fact]
    public async Task Countback_IdenticalRecordsShareAPosition()
    {
        using var fixture = new SeriesFixture(races: 2);
        await fixture.Submit(1, [1, 2]);
        await fixture.Submit(2, [2, 1]);

        var series = await fixture.Load();

        Assert.Equal(1, Driver(series, 1).Position);
        Assert.Equal(1, Driver(series, 2).Position);
    }

    [Fact]
    public async Task ResultsFromAnotherSeries_DontCount()
    {
        using var fixture = new SeriesFixture(races: 2, droppedRaces: 1);
        await fixture.Submit(1, [1, 2, 3, 4]);

        await using (var db = fixture.CreateContext())
        {
            db.Series.Add(new DbSeries { Id = 2, Title = "Last season" });
            db.Races.Add(new DbRace { Id = 10, SeriesId = 2, Title = "Old race", ScoringTableId = 1 });
            await db.SaveChangesAsync();
        }

        fixture.AddResult(raceId: 10, driverId: 2, position: 1);

        var series = await fixture.Load();

        Assert.Equal(6, Driver(series, 2).Points);
        Assert.Equal(1, Driver(series, 2).RacesDone);
        Assert.Equal(1, Assert.Single(Driver(series, 2).Results).RaceId);
        Assert.Equal(6, series.Teams.Single(t => t.Id == 2).Points);
    }

    [Fact]
    public async Task FinalOrder_CountsEverywhere_AndKeepsTheOrderOnTrack()
    {
        using var fixture = new SeriesFixture(races: 1);
        await fixture.Submit(1, [1, 2, 3, 4], fastestLap: 1);
        fixture.SetFinalOrder(1, 2, 3, 1, 4);

        var series = await fixture.Load();

        Assert.Equal([5, 10, 6, 3], new[] { 1, 2, 3, 4 }.Select(id => Driver(series, id).Points));
        Assert.Equal([5, 10, 6, 3], new[] { 1, 2, 3, 4 }.Select(id => series.Teams.Single(t => t.Id == id).Points));
        Assert.Equal((3, 1), (Driver(series, 1).Results.Single().Position, Driver(series, 1).Results.Single().TrackPosition));

        await using var db = fixture.CreateContext();
        var drivers = new DriverProcessor(db);
        Assert.Equal([2], (await drivers.GetDriverOverviews()).Where(d => d.Wins == 1).Select(d => d.Id));
        Assert.Equal([2, 3, 1, 4], (await new ResultProcessor(db, drivers).GetResults(raceId: 1)).Select(r => r.Driver.Id));
    }

    [Fact]
    public async Task Disqualified_GivesNoPoints_UntilTheResultsChange()
    {
        using var fixture = new SeriesFixture(races: 1);
        await fixture.Submit(1, [1, 2, 3, 4], fastestLap: 1);
        fixture.SetFinalOrder(1, 2, 3, 4, 1);
        fixture.Disqualify(1, 1);
        fixture.Context.ChangeTracker.Clear();

        var series = await fixture.Load();

        // Also not for the fastest lap, and not for the team.
        Assert.Equal((0, true, 1), (Driver(series, 1).Points, Driver(series, 1).Results.Single().IsDisqualified, Driver(series, 1).Results.Single().TrackPosition));
        Assert.Equal(0, series.Teams.Single(t => t.Id == 1).Points);

        await fixture.Submit(1, [1, 3, 2, 4]);
        Assert.False(Driver(await fixture.Load(), 1).Results.Single().IsDisqualified);
        Assert.Equal(10, Driver(await fixture.Load(), 1).Points);
    }

    [Fact]
    public async Task FinalOrder_StaysUntilTheResultsChange()
    {
        using var fixture = new SeriesFixture(races: 2);
        await fixture.Submit(1, [1, 2, 3, 4]);
        await fixture.Submit(2, [1, 2, 3, 4]);
        fixture.SetFinalOrder(1, 2, 1, 3, 4);
        fixture.SetFinalOrder(2, 2, 1, 3, 4);
        fixture.Context.ChangeTracker.Clear();

        // Only another driver with the fastest lap.
        await fixture.Submit(1, [1, 2, 3, 4], fastestLap: 3);
        Assert.Equal([2, 2], Driver(await fixture.Load(), 1).Results.Select(r => r.Position));

        await fixture.Submit(1, [1, 2, 4]);
        var changed = await fixture.Load();
        Assert.Equal([1, 2, 3], new[] { 1, 2, 4 }.Select(id => Driver(changed, id).Results.Single(r => r.RaceId == 1).Position));
        Assert.Equal(2, Driver(changed, 1).Results.Single(r => r.RaceId == 2).Position);
    }

    [Fact]
    public async Task FastestLapBonus_IsPartOfRacePointsAndTotals()
    {
        using var fixture = new SeriesFixture(races: 1);
        await fixture.Submit(1, [1, 2, 3, 4], fastestLap: 1);

        var series = await fixture.Load();

        Assert.Equal(11, Driver(series, 1).Results.Single().Points);
        Assert.Equal(11, Driver(series, 1).Points);
        Assert.Equal(11, series.Teams.Single(t => t.Id == 1).Points);
        Assert.Equal(6, Driver(series, 2).Results.Single().Points);
    }
}
