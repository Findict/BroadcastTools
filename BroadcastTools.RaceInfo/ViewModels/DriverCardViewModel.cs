using System.Text.RegularExpressions;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>What the info card of a driver shows. Everything that says nothing about this driver is left out.</summary>
public partial class DriverCardViewModel
{
    /// <summary>Next to the number of races.</summary>
    private const int _maxHighlights = 3;

    /// <summary>A lower place in the championship is nothing to show off.</summary>
    private const int _lowestGoodSeason = 5;

    /// <summary>Every so many races is worth mentioning.</summary>
    private const int _milestone = 25;

    public int DriverId { get; set; }

    public string? Name { get; set; }

    public string? Nickname { get; set; }

    public string? FlagCode { get; set; }

    public int? DriverNumber { get; set; }

    /// <summary>The team they drive for in this race. Null for a reserve driver without one.</summary>
    public Team? Team { get; set; }

    public bool IsReserveDriver { get; set; }

    /// <summary>The championship they join, for someone who never raced before. There are no facts then.</summary>
    public string? FirstTimeIn { get; set; }

    /// <summary>Null when they haven't raced in this season yet.</summary>
    public SeasonFact? Season { get; set; }

    /// <summary>The highlights, and the number of races at the end.</summary>
    public List<DriverFact> Facts { get; set; } = [];

    /// <param name="serie">The series that is being broadcast.</param>
    /// <param name="race">The race that is being broadcast.</param>
    public static DriverCardViewModel Create(DriverCareer career, SerieDetails serie, Race? race, Team? team)
    {
        var entry = serie.Participants.FirstOrDefault(p => p.DriverId == career.Driver.Id);
        var card = new DriverCardViewModel
        {
            DriverId = career.Driver.Id,
            Name = career.Driver.Name,
            Nickname = career.Driver.Nickname,
            FlagCode = career.Driver.FlagCode,
            DriverNumber = entry?.DriverNumber,
            Team = team,
            IsReserveDriver = entry?.Team == null,
        };

        if (career.Races == 0)
        {
            card.FirstTimeIn = GetChampionshipName(serie);
            return card;
        }

        if (entry is { RacesDone: > 0 }) card.Season = new SeasonFact(entry.Position, entry.Points);

        card.Facts = [.. GetHighlights(career).Take(_maxHighlights), GetRaces(career, race)];

        return card;
    }

    /// <summary>The most impressive first.</summary>
    private static IEnumerable<DriverFact> GetHighlights(DriverCareer career)
    {
        if (career.Titles > 0) yield return new DriverFact(career.Titles == 1 ? "Championship" : "Championships", career.Titles.ToString(), IsTitle: true);

        if (career.Wins > 0)
        {
            yield return new DriverFact(career.Wins == 1 ? "Win" : "Wins", career.Wins.ToString());
        }
        else if (career.BestResult is { } best)
        {
            yield return new DriverFact("Best finish", best.Result.Position.ToString(), Describe(career, best), IsPosition: true);
        }

        if (career.Podiums > 0) yield return new DriverFact(career.Podiums == 1 ? "Podium" : "Podiums", career.Podiums.ToString());

        // The rest only gets a place when there is less to tell above.
        if (career.Titles == 0 && career.BestSeason is { Entry.Position: <= _lowestGoodSeason } season)
        {
            yield return new DriverFact("Best season", season.Entry!.Position.ToString(), GetSeasonName(season.Progress.Serie), IsPosition: true);
        }

        if (career.FastestLaps > 0) yield return new DriverFact(career.FastestLaps == 1 ? "Fastest lap" : "Fastest laps", career.FastestLaps.ToString());

        if (career.PointsFinishes > 0) yield return new DriverFact(career.PointsFinishes == 1 ? "Points finish" : "Points finishes", career.PointsFinishes.ToString());

        // With a single race this is the same race as the best finish.
        if (career is { Races: > 1, Debut: { } debut } && career.GetSeason(debut) is { } first)
        {
            yield return new DriverFact("Debut", GetSeasonName(first.Progress.Serie), debut.Race.Title);
        }
    }

    private static DriverFact GetRaces(DriverCareer career, Race? race)
    {
        var isStillToCome = race != null && career.Results.All(r => r.Race.Id != race.Id);
        var seasons = career.Seasons.Count(s => s.Results.Count > 0);

        var detail =
            isStillToCome && (career.Races + 1) % _milestone == 0 ? $"Today is race number {career.Races + 1}"
            : seasons > 1 ? $"In {seasons} seasons"
            : null;

        return new DriverFact(career.Races == 1 ? "Race" : "Races", career.Races.ToString(), detail);
    }

    private static string Describe(DriverCareer career, RaceRecord record) =>
        career.GetSeason(record) is { } season ? $"{record.Race.Title}, {GetSeasonName(season.Progress.Serie)}" : record.Race.Title;

    /// <summary>"Season 9" of "Grand Prix Classics Season 9", or the whole title when it has no such thing.</summary>
    private static string GetSeasonName(SerieDetails serie) =>
        SeasonPattern().Match(serie.Title ?? "") is { Success: true } match ? match.Value.Trim() : serie.Title ?? serie.ShortName ?? "";

    /// <summary>"Grand Prix Classics" of "Grand Prix Classics Season 9".</summary>
    private static string GetChampionshipName(SerieDetails serie) =>
        SeasonPattern().Replace(serie.Title ?? "", "").Trim() is { Length: > 0 } name ? name : "the championship";

    [GeneratedRegex(@"\bSeason\s+\d+\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex SeasonPattern();
}

/// <summary>How a driver does in the current season.</summary>
public record SeasonFact(int Position, int Points);

/// <param name="IsPosition">The value is a position, which has a look of its own in each style.</param>
/// <param name="IsTitle">The value is a number of championships.</param>
public record DriverFact(string Label, string Value, string? Detail = null, bool IsPosition = false, bool IsTitle = false);
