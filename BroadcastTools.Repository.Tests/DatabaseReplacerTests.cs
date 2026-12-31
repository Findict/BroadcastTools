using System.Text.Json;
using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Import;
using BroadcastTools.Repository.Processors;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Tests;

public sealed class DatabaseReplacerTests : IDisposable
{
    private static readonly Dictionary<string, byte[]> _images = new() { ["a1"] = [1], ["b2"] = [2] };

    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory("broadcast-tools-test-");
    private readonly string _path;
    private readonly DriverInfoDbContext _db;

    public DatabaseReplacerTests()
    {
        _path = Path.Combine(_folder.FullName, "Test.db");
        _db = Open(_path);
        _db.Database.Migrate();
    }

    public void Dispose()
    {
        _db.Dispose();
        _folder.Delete(recursive: true);
    }

    private static DriverInfoDbContext Open(string path) =>
        new(new DbContextOptionsBuilder<DriverInfoDbContext>().UseSqlite($"Data Source={path};Pooling=false").Options);

    /// <summary>As the website sends it, with something in it that this app doesn't know.</summary>
    private static WebsiteLeague CreateLeague() => JsonSerializer.Deserialize<WebsiteLeague>("""
        {
          "seasons": [{ "id": 3, "title": "Season 1", "shortName": "S1", "droppedRaces": 1, "logoId": 8 }],
          "races": [
            { "id": 20, "seasonId": 3, "title": "First", "roundNumber": 1, "flagCode": "nl", "laps": 30, "startTime": "2027-01-31 19:00:00", "scoringTableId": 5, "videoId": "x" },
            { "id": 21, "seasonId": 3, "title": "Second", "roundNumber": 2, "flagCode": null, "laps": null, "startTime": null, "scoringTableId": null, "videoId": null }
          ],
          "teams": [{ "id": 11, "seasonId": 3, "name": "Ferrari", "color": "#ff0000", "flagCode": "it", "logoId": 7 }],
          "drivers": [{ "id": 31, "name": "Anna", "nickname": "Ace", "flagCode": "nl" }, { "id": 32, "name": "Ben", "nickname": null, "flagCode": null }],
          "entries": [{ "seasonId": 3, "driverId": 31, "driverNumber": 7, "teamId": 11 }, { "seasonId": 3, "driverId": 32, "driverNumber": null, "teamId": null }],
          "results": [
            { "raceId": 20, "driverId": 31, "position": 1, "status": "finished", "fastestLap": true, "teamId": 11 },
            { "raceId": 20, "driverId": 32, "position": 2, "status": "dnf", "fastestLap": false, "teamId": 11 }
          ],
          "scoringTables": [{ "id": 5, "name": "Points", "fastestLapPoints": 1, "points": [10, 6] }],
          "logos": [{ "id": 7, "name": "Ferrari", "description": null, "version": "a1" }, { "id": 8, "name": "League", "description": "Round", "version": "b2" }],
          "site": { "discordUrl": "https://discord.gg/x", "logoId": null }
        }
        """, JsonSerializerOptions.Web)!;

    private void AddOwnData()
    {
        _db.Set<DbCarSpec>().Add(new DbCarSpec { Id = 4, Name = "Hybrid" });
        _db.Logos.Add(new DbLogo { Id = 1, Name = "ferrari", Version = LogoProcessor.GetVersion([9, 9]), Image = new DbLogoImage { Data = [9, 9] } });
        _db.Series.Add(new DbSeries { Id = 1, Title = "Season 1", ShortName = "S1" });
        _db.Series.Add(new DbSeries { Id = 2, Title = "Only here", ShortName = "OH" });
        _db.Teams.Add(new DbTeam { Id = 1, SeriesId = 1, Name = "Ferrari", CarSpecId = 4, LogoId = 1 });
        _db.Drivers.Add(new DbDriver { Id = 1, Name = "Anna", GameNames = [new DbDriverGameName { Name = "anna_racing" }] });
        _db.Drivers.Add(new DbDriver { Id = 2, Name = "Zoe" });
        _db.Races.Add(new DbRace { Id = 1, SeriesId = 1, Title = "Third" });
        _db.DriverResults.Add(new DbDriverResult { RaceId = 1, DriverId = 1, Position = 1, Status = "Driving" });
        _db.SaveChanges();
        _db.ChangeTracker.Clear();
    }

    [Fact]
    public async Task Everything_of_the_website_ends_up_in_an_empty_database()
    {
        Assert.True((await DatabaseReplacer.Compare(_db, CreateLeague())).IsEmpty);

        await DatabaseReplacer.Replace(_db, CreateLeague(), _images);

        var serie = (await new SeriesProcessor(_db).GetSerieAsync(3))!;
        Assert.Equal(("Season 1", "S1", 1, 8), (serie.Title, serie.ShortName, serie.DroppedRaces, serie.LogoId));
        Assert.Equal(new DateTime(2027, 1, 31, 19, 0, 0), serie.Races[0].StartTime);
        Assert.Equal([31, 32], serie.Participants.Select(p => p.DriverId));
        // Won with the fastest lap, and nothing for a retirement... which only counts as such when the status is right.
        Assert.Equal(11, serie.Participants[0].Points);
        Assert.Equal("Dnf", serie.Participants[1].Results.Single().Status);
        Assert.Equal("Ferrari", serie.Participants[0].Team!.Name);
        Assert.Null(serie.Participants[1].Team);
        Assert.Equal([2], await new LogoProcessor(_db).GetImage(8));
        Assert.Equal("Ace", (await new DriverProcessor(_db).GetDrivers()).Single(d => d.Id == 31).Nickname);
    }

    [Fact]
    public async Task The_order_of_the_stewards_comes_along()
    {
        await DatabaseReplacer.Replace(_db, CreateLeague() with { FinalPositions = [new(20, 32, 1), new(20, 31, 2)] }, _images);

        var serie = (await new SeriesProcessor(_db).GetSerieAsync(3))!;
        Assert.Equal([(31, 7, 2, 1), (32, 10, 1, 2)], serie.Participants.OrderBy(p => p.DriverId).Select(p => (p.DriverId, p.Points, p.Results.Single().Position, p.Results.Single().TrackPosition)));
    }

    [Fact]
    public async Task Someone_who_is_disqualified_gets_no_points()
    {
        await DatabaseReplacer.Replace(_db, CreateLeague() with { FinalPositions = [new(20, 32, 1), new(20, 31, 2, true)] }, _images);

        var serie = (await new SeriesProcessor(_db).GetSerieAsync(3))!;
        Assert.Equal([(31, 0, true), (32, 10, false)], serie.Participants.OrderBy(p => p.DriverId).Select(p => (p.DriverId, p.Points, p.Results.Single().IsDisqualified)));
    }

    [Fact]
    public async Task It_replaces_what_was_there_and_keeps_what_only_this_app_knows()
    {
        AddOwnData();

        var backup = await DatabaseReplacer.Replace(_db, CreateLeague(), _images);

        Assert.Equal(["Season 1"], await _db.Series.Select(s => s.Title).ToListAsync());
        Assert.Equal(["Anna", "Ben"], await _db.Drivers.OrderBy(d => d.Name).Select(d => d.Name).ToListAsync());
        Assert.Equal((31, "anna_racing"), await _db.DriverGameNames.Select(n => ValueTuple.Create(n.DriverId, n.Name)).SingleAsync());
        Assert.Equal(("Hybrid", 4), await _db.Teams.Select(t => ValueTuple.Create(t.CarSpec!.Name, t.CarSpecId!.Value)).SingleAsync());
        // The picture that was here is sharper than the one of the website.
        Assert.Equal([9, 9], await new LogoProcessor(_db).GetImage(7));

        await using var old = Open(backup);
        Assert.Equal(["Only here", "Season 1"], await old.Series.OrderBy(s => s.Title).Select(s => s.Title).ToListAsync());
        Assert.Equal(["Backups", "Test.db"], _folder.GetFileSystemInfos().Select(f => f.Name).Order());
    }

    [Fact]
    public async Task It_tells_what_is_not_on_the_website()
    {
        AddOwnData();

        var comparison = await DatabaseReplacer.Compare(_db, CreateLeague());

        Assert.False(comparison.IsEmpty);
        Assert.Equal(["Only here"], comparison.Series);
        Assert.Equal(["Third (S1)"], comparison.Results);
        Assert.Equal(["Zoe"], comparison.Drivers);
    }

    [Fact]
    public async Task Nothing_changes_when_the_data_makes_no_sense()
    {
        AddOwnData();
        var league = CreateLeague();
        league.Results.Add(new WebsiteResult(999, 31, 1, "finished", false, null));

        await Assert.ThrowsAsync<DbUpdateException>(() => DatabaseReplacer.Replace(_db, league, _images));

        Assert.Equal(2, await _db.Series.CountAsync());
        Assert.Equal(["Test.db"], _folder.GetFileSystemInfos().Select(f => f.Name));
    }

    [Fact]
    public async Task Another_page_that_is_still_open_sees_the_new_data()
    {
        AddOwnData();
        await using var other = Open(_path);
        Assert.Equal(2, await other.Series.CountAsync());

        await DatabaseReplacer.Replace(_db, CreateLeague(), _images);

        Assert.Equal(3, (await other.Series.AsNoTracking().SingleAsync()).Id);
    }
}
