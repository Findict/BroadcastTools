using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.Tests;

public class DriverCardTests
{
    private const int _driverId = 1;

    private static readonly Team _team = new() { Id = 1, Name = "Team" };

    /// <summary>A race of the driver: position 0 did not finish. Points are 11 minus the position.</summary>
    private record Drive(int Position, bool FastestLap = false);

    /// <param name="Place">Of the driver in the championship.</param>
    /// <param name="RacesToCome">Races without results.</param>
    private record Season(int Number, int Place, Drive[] Drives, int RacesToCome = 0);

    /// <summary>The card in the last season, for its first race without results.</summary>
    private static DriverCardViewModel CreateCard(params Season[] seasons) => CreateCard(_team, seasons);

    private static DriverCardViewModel CreateCard(Team? team, params Season[] seasons)
    {
        var results = new List<RaceRecord>();
        var progress = new List<SeriesProgress>();
        var driver = new Driver { Id = _driverId, Name = "Driver", Nickname = "The Test", FlagCode = "nl" };

        foreach (var season in seasons)
        {
            var races = Enumerable.Range(1, season.Drives.Length + season.RacesToCome)
                .Select(round => new Race { Id = season.Number * 100 + round, SeriesId = season.Number, RoundNumber = round, Title = $"Race {round}" })
                .ToList();
            var own = season.Drives.Select((d, i) => new DriverResult
            {
                RaceId = races[i].Id,
                Position = d.Position == 0 ? 20 : d.Position,
                Points = d.Position == 0 ? 0 : Math.Max(11 - d.Position, 0),
                Status = d.Position == 0 ? "Dnf" : "Driving",
                FastestLap = d.FastestLap,
            }).ToList();

            results.AddRange(own.Select((r, i) => new RaceRecord { Race = races[i], Driver = driver, Team = team, Result = r }));
            progress.Insert(0, new SeriesProgress(new SerieDetails
            {
                Id = season.Number,
                Title = $"Grand Prix Classics Season {season.Number}",
                Races = races,
                Teams = [],
                Participants = [new SerieDriver { DriverId = _driverId, DriverNumber = 7, Team = team, Position = season.Place, Points = own.Sum(r => r.Points), RacesDone = own.Count, Results = own }],
            }));
        }

        var current = progress[0].Serie;
        var race = current.Races.FirstOrDefault(r => results.All(o => o.Race.Id != r.Id));

        return DriverCardViewModel.Create(new DriverCareer(driver, results, progress), current, race, team);
    }

    private static Drive[] Finishes(params int[] positions) => [.. positions.Select(p => new Drive(p))];

    [Fact]
    public void Newcomer_OnlyGetsAWelcome()
    {
        var card = CreateCard(new Season(9, 1, [], RacesToCome: 8));

        Assert.Equal("Grand Prix Classics", card.FirstTimeIn);
        Assert.Equal(("Driver", "The Test", "nl", 7, "Team"), (card.Name, card.Nickname, card.FlagCode, card.DriverNumber, card.Team?.Name));
        Assert.Null(card.Season);
        Assert.Empty(card.Facts);
    }

    [Fact]
    public void Champion_ShowsTitlesWinsPodiumsAndRaces()
    {
        var card = CreateCard(new Season(1, 1, Finishes(1, 1, 3)), new Season(2, 1, Finishes(1, 2)), new Season(3, 4, [new(5, FastestLap: true)], RacesToCome: 3));

        Assert.Null(card.FirstTimeIn);
        Assert.Equal(new SeasonFact(4, 6), card.Season);
        Assert.Equal([new("Championships", "2", IsTitle: true), new("Wins", "3"), new("Podiums", "5"), new("Races", "6", "In 3 seasons")], card.Facts);
    }

    [Fact]
    public void WithoutAWin_ShowsWhereTheBestFinishWasFirstReached()
    {
        var card = CreateCard(new Season(1, 8, Finishes(6, 4, 0)), new Season(2, 9, Finishes(4, 9), RacesToCome: 1));

        Assert.Equal([new("Best finish", "4", "Race 2, Season 1", IsPosition: true), new("Points finishes", "4"), new("Debut", "Season 1", "Race 1"), new("Races", "5", "In 2 seasons")], card.Facts);
    }

    [Fact]
    public void ASingleWin_IsNotPlural_AndRoomIsFilledWithTheNextBest()
    {
        var card = CreateCard(new Season(1, 3, [new(1), new(12, FastestLap: true)]), new Season(2, 6, [], RacesToCome: 2));

        Assert.Equal([new("Win", "1"), new("Podium", "1"), new("Best season", "3", "Season 1", IsPosition: true), new("Races", "2")], card.Facts);
    }

    [Fact]
    public void AnUnfinishedSeason_IsNoTitleAndNoBestSeason()
    {
        var card = CreateCard(new Season(1, 1, Finishes(1, 1), RacesToCome: 1));

        Assert.Equal(["Wins", "Podiums", "Points finishes", "Races"], card.Facts.Select(f => f.Label));
        Assert.Equal(1, card.Season?.Position);
    }

    [Fact]
    public void BeforeTheFirstRaceOfASeason_ThereIsNoSeason()
    {
        var card = CreateCard(new Season(1, 9, Finishes(12)), new Season(2, 1, [], RacesToCome: 8));

        Assert.Null(card.Season);
        Assert.Equal([new("Best finish", "12", "Race 1, Season 1", IsPosition: true), new("Race", "1")], card.Facts);
    }

    [Fact]
    public void OnlyRetirements_LeaveJustTheNumberOfRaces()
    {
        var card = CreateCard(new Season(1, 20, Finishes(0), RacesToCome: 1));

        Assert.Equal([new("Race", "1")], card.Facts);
    }

    [Theory]
    [InlineData(23, 1, null)]
    [InlineData(24, 1, "Today is race number 25")]
    [InlineData(49, 1, "Today is race number 50")]
    // After its results are in, the race is counted.
    [InlineData(24, 0, null)]
    public void AMilestone_IsMentionedOnTheDay(int races, int toCome, string? expected)
    {
        var card = CreateCard(new Season(1, 9, Finishes([.. Enumerable.Repeat(15, races)]), RacesToCome: toCome));

        Assert.Equal(new DriverFact("Races", races.ToString(), expected), card.Facts[^1]);
    }

    [Fact]
    public void WithoutATeam_ItIsAReserveDriver()
    {
        var card = CreateCard(team: null, new Season(1, 9, Finishes(8), RacesToCome: 1));

        Assert.Null(card.Team);
        Assert.True(card.IsReserveDriver);
    }
}
