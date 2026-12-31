using System.Text.Json;
using BroadcastTools.RaceInfo.Website;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.Tests;

public class SeasonUploadTests
{
    private static readonly string _key = new('k', 43);

    private static SeasonUpload CreateUpload()
    {
        var table = new ScoringTable { Id = 9, Name = "Points", FastestLapPoints = 1, Table = [new() { Position = 3, Points = 4 }, new() { Position = 1, Points = 10 }] };
        var team = new Team { Id = 5, Name = "Team", Color = "", FlagCode = "it", LogoId = 7 };
        var races = new List<Race>
        {
            new() { Id = 1, Title = "First", RoundNumber = 1, Laps = 0, ScoringTable = table, StartTime = new DateTime(2027, 1, 31, 19, 0, 0) },
            new() { Id = 2, Title = "Second", RoundNumber = 2, ScoringTable = table },
        };
        Driver[] drivers = [new() { Id = 1, Name = "Entered", Nickname = " " }, new() { Id = 2, Name = "Left the season" }, new() { Id = 3, Name = "Never there" }];

        RaceRecord Record(Driver driver, int position, string status, int? teamId, bool fastestLap = false) =>
            new() { Race = races[0], Driver = driver, Result = new DriverResult { RaceId = 1, Position = 10 - position, TrackPosition = position, Status = status, TeamId = teamId, FastestLap = fastestLap } };

        return SeasonUpload.Create(
            new SerieDetails { Id = 4, Title = "Season", ShortName = "", DroppedRaces = 1, LogoId = 8, Races = races, Teams = [team], Participants = [new SerieDriver { DriverId = 1, DriverNumber = 52, Team = team }] },
            [Record(drivers[1], 2, "Dnf", 999), Record(drivers[0], 1, "Driving", 5, fastestLap: true), Record(drivers[2], 3, "NotPresent", null)],
            drivers,
            [new Logo { Id = 7, Name = "Used", Version = "x" }, new Logo { Id = 8, Name = "Of the season", Version = "y" }, new Logo { Id = 9, Name = "Not used", Version = "z" }]);
    }

    [Fact]
    public void HasOnlyWhatBelongsToTheSeason()
    {
        var upload = CreateUpload();

        Assert.Equal([1, 2], upload.Drivers.Take(2).Select(d => d.Id));
        Assert.Equal(8, upload.Season.LogoId);
        Assert.Equal(["Used", "Of the season"], upload.Logos.Select(l => l.Name));
        Assert.Equal([new UploadEntry(1, 52, 5)], upload.Entries);
        Assert.Equal([10, 0, 4], Assert.Single(upload.ScoringTables).Points);
    }

    [Fact]
    public void TranslatesResults()
    {
        var races = CreateUpload().Races;

        Assert.Equal([new UploadResult(1, 1, "finished", true, 5), new UploadResult(2, 2, "dnf", false, null)], races[0].Results);
        Assert.Equal("2027-01-31 19:00:00", races[0].StartTime);
        Assert.Empty(races[1].Results);
        Assert.Null(races[1].StartTime);
    }

    /// <summary>The website keeps what it has for everything that is null, so an empty text may not erase anything.</summary>
    [Fact]
    public void SendsNothingForWhatIsEmpty()
    {
        var upload = CreateUpload();

        Assert.Null(upload.Season.ShortName);
        Assert.Null(upload.Teams[0].Color);
        Assert.Null(upload.Drivers[0].Nickname);
        Assert.Null(upload.Races[0].Laps);
        Assert.Contains("\"droppedRaces\":1", JsonSerializer.Serialize(upload, JsonSerializerOptions.Web));
    }

    [Theory]
    [InlineData(new byte[] { 0x52, 0x49, 0x46, 0x46, 1, 2 }, "image/webp")]
    [InlineData(new byte[] { 0xff, 0xd8, 0xff, 0xe0 }, "image/jpeg")]
    [InlineData(new byte[] { 0x89, 0x50, 0x4e, 0x47 }, "image/png")]
    public void KnowsTheKindOfImage(byte[] image, string type) => Assert.Equal(type, TeamLogos.GetImageType(image));

    [Fact]
    public void ReadsConnectionCodes()
    {
        var code = ConnectionCode.Parse($" https://api.example.test/#{_key}\n");

        Assert.Equal(new ConnectionCode(new Uri("https://api.example.test"), _key), code);
        Assert.Equal(code, ConnectionCode.Parse(code!.ToString()));
        Assert.NotNull(ConnectionCode.Parse($"http://localhost:8787/#{_key}"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("hello")]
    [InlineData("https://api.example.test/")]
    [InlineData("https://api.example.test/#short")]
    [InlineData("http://api.example.test/#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk")]
    [InlineData("file:///c:/#kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk")]
    public void RefusesEverythingElse(string text) => Assert.Null(ConnectionCode.Parse(text));
}
