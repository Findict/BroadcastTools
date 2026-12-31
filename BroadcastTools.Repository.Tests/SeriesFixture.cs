using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Tests;

/// <summary>
/// An in-memory database holding one series with four drivers (ids 1-4), one team per driver (same ids)
/// and the given number of races (ids from 1). Points are 10-6-4-3, plus 1 for the fastest lap.
/// </summary>
internal sealed class SeriesFixture : IDisposable
{
    public const int SeriesId = 1;

    private readonly SqliteConnection _connection = new("Data Source=:memory:");

    // The app keeps one context alive per browser session, so tests can opt into sharing this one.
    public DriverInfoDbContext Context { get; }

    public SeriesFixture(int races, int droppedRaces = 0)
    {
        _connection.Open();
        Context = CreateContext();

        using var db = CreateContext();
        db.Database.Migrate();

        db.ScoringTables.Add(new DbScoringTable
        {
            Id = 1,
            Name = "Test",
            FastestLapPoints = 1,
            Scorings = new[] { 10, 6, 4, 3 }.Select((p, i) => new DbScoring { Position = i + 1, Points = p }).ToList(),
        });
        db.Series.Add(new DbSeries { Id = SeriesId, Title = "Test", ShortName = "T", DroppedRaces = droppedRaces });

        for (var id = 1; id <= 4; id++)
        {
            db.Drivers.Add(new DbDriver { Id = id, Name = $"Driver {id}" });
            db.Teams.Add(new DbTeam { Id = id, SeriesId = SeriesId, Name = $"Team {id}" });
            db.SeriesEntry.Add(new DbSeriesEntry { SeriesId = SeriesId, DriverId = id, TeamId = id, DriverNumber = id });
        }

        for (var id = 1; id <= races; id++)
        {
            db.Races.Add(new DbRace { Id = id, SeriesId = SeriesId, Title = $"Race {id}", RoundNumber = id, ScoringTableId = 1 });
        }

        db.SaveChanges();
    }

    public DriverInfoDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<DriverInfoDbContext>().UseSqlite(_connection).Options);

    /// <summary>Submits a result; drivers are given in finishing order.</summary>
    public async Task<bool> Submit(int raceId, int[] finishingOrder, int fastestLap = 0) =>
        await new ResultProcessor(Context, new DriverProcessor(Context)).ApplyResults(new RaceResults
        {
            RaceId = raceId,
            FastestLapDriverId = fastestLap,
            DriverResults = finishingOrder.Select((driverId, i) => Result(driverId, i + 1)).ToList(),
        });

    /// <summary>Stores a single result directly, for finishing positions that need no full field.</summary>
    public void AddResult(int raceId, int driverId, int position)
    {
        using var db = CreateContext();
        db.DriverResults.Add(new DbDriverResult { RaceId = raceId, DriverId = driverId, TeamId = driverId, Position = position, Status = "Driving" });
        db.SaveChanges();
    }

    /// <summary>As the website would send it, with everyone of the race in the order of the stewards.</summary>
    public void SetFinalOrder(int raceId, params int[] order)
    {
        using var db = CreateContext();
        foreach (var result in db.DriverResults.Where(r => r.RaceId == raceId)) result.FinalPosition = Array.IndexOf(order, result.DriverId) + 1;
        db.SaveChanges();
    }

    /// <summary>Puts a driver behind everyone else of the race.</summary>
    public void Disqualify(int raceId, int driverId)
    {
        using var db = CreateContext();
        db.DriverResults.Single(r => r.RaceId == raceId && r.DriverId == driverId).IsDisqualified = true;
        db.SaveChanges();
    }

    public async Task<SerieDetails> Load()
    {
        await using var db = CreateContext();
        return (await new SeriesProcessor(db).GetSerieAsync(SeriesId))!;
    }

    public void Dispose()
    {
        Context.Dispose();
        _connection.Dispose();
    }

    private static DriverRaceResult Result(int driverId, int position) =>
        new() { DriverId = driverId, TeamId = driverId, Position = position, Status = "Driving" };
}
