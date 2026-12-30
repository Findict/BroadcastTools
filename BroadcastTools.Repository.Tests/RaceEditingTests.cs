using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;

namespace BroadcastTools.Repository.Tests;

public class RaceEditingTests
{
    [Fact]
    public async Task Races_AreInCalendarOrder_WhateverRacesTheFirstDriverDid()
    {
        using var fixture = new SeriesFixture(races: 4);
        fixture.AddResult(raceId: 3, driverId: 1, position: 1);
        fixture.AddResult(raceId: 1, driverId: 2, position: 1);

        var series = await fixture.Load();

        Assert.Equal([1, 2, 3, 4], series.Races.Select(r => r.RoundNumber));
    }

    [Fact]
    public async Task ResubmittingResults_RemovesDriversLeftOut()
    {
        using var fixture = new SeriesFixture(races: 2);
        await fixture.Submit(1, [1, 2, 3, 4]);
        await fixture.Submit(2, [1, 2, 3, 4]);

        // Load through the shared context first, as the control page does.
        var processor = new SeriesProcessor(fixture.Context);
        await processor.GetSerieAsync(SeriesFixture.SeriesId);

        Assert.True(await fixture.Submit(1, [1, 2, 3]));

        foreach (var series in new[] { await processor.GetSerieAsync(SeriesFixture.SeriesId), await fixture.Load() })
        {
            var removed = series.Participants.Single(p => p.DriverId == 4);
            Assert.Equal(2, Assert.Single(removed.Results).RaceId);
            Assert.Equal(3, removed.Points);
        }
    }

    [Fact]
    public async Task ResubmittingResults_UpdatesAddsAndRemovesTogether()
    {
        using var fixture = new SeriesFixture(races: 2);
        await fixture.Submit(1, [1, 2, 3], fastestLap: 1);
        await fixture.Submit(2, [1, 2, 3, 4]);

        await fixture.Submit(1, [4, 2, 1], fastestLap: 4);

        await using var check = fixture.CreateContext();
        var results = check.DriverResults.Where(r => r.RaceId == 1).OrderBy(r => r.Position).ToList();
        Assert.Equal([4, 2, 1], results.Select(r => r.DriverId));
        Assert.Equal([true, false, false], results.Select(r => r.HadFastestLap));
        Assert.Equal([1, 2, 3, 4], check.DriverResults.Where(r => r.RaceId == 2).OrderBy(r => r.Position).Select(r => r.DriverId));
    }

    [Fact]
    public async Task ResubmittingResults_KeepsDriversWhoLeftTheSeries()
    {
        using var fixture = new SeriesFixture(races: 1);
        await fixture.Submit(1, [1, 2, 3, 4]);

        await using (var db = fixture.CreateContext())
        {
            db.SeriesEntry.Remove(db.SeriesEntry.Single(e => e.DriverId == 4));
            await db.SaveChangesAsync();
        }

        await fixture.Submit(1, [2, 1, 3]);

        await using var check = fixture.CreateContext();
        Assert.Contains(check.DriverResults, r => r.RaceId == 1 && r.DriverId == 4);
    }

    [Fact]
    public async Task SubmittingNoDrivers_LeavesExistingResultsAlone()
    {
        using var fixture = new SeriesFixture(races: 1);
        await fixture.Submit(1, [1, 2, 3, 4]);

        Assert.False(await fixture.Submit(1, []));

        await using var check = fixture.CreateContext();
        Assert.Equal(4, check.DriverResults.Count());
    }

    [Fact]
    public async Task EditRace_SavesStartTime()
    {
        using var fixture = new SeriesFixture(races: 1);
        var newStart = new DateTime(2027, 6, 1, 20, 0, 0);

        await new SeriesProcessor(fixture.Context).EditRace(new EditSeriesRaceModel
        {
            RaceId = 1,
            SeriesId = SeriesFixture.SeriesId,
            Title = "Race 1",
            ScoringTableId = 1,
            StartTime = newStart,
        });

        Assert.Equal(newStart, (await fixture.Load()).Races.Single().StartTime);
    }
}
