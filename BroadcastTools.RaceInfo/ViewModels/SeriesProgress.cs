using System.Globalization;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>How far a series is.</summary>
public class SeriesProgress
{
    private readonly HashSet<int> _racesWithResults;
    private readonly List<DateTime> _dates;

    public SeriesProgress(SerieDetails serie)
    {
        Serie = serie;
        _racesWithResults = serie.Participants.SelectMany(p => p.Results).Select(r => r.RaceId).ToHashSet();
        _dates = [.. serie.Races.Select(r => r.StartTime).OfType<DateTime>().Order()];
        NextRace = serie.Races.FirstOrDefault(r => !HasResults(r) && r.StartTime >= DateTime.Now.AddHours(-12));
    }

    public SerieDetails Serie { get; }

    public int RacesDone => _racesWithResults.Count;

    public bool HasStarted => RacesDone > 0;

    public bool IsFinished => HasStarted && RacesDone >= Serie.Races.Count;

    /// <summary>The first race still to come.</summary>
    public Race? NextRace { get; }

    /// <summary>The champion, once the series is finished.</summary>
    public SerieDriver? Leader => HasStarted ? Serie.Participants.FirstOrDefault() : null;

    public Team? LeadingTeam => HasStarted ? Serie.Teams.MinBy(t => t.Position) : null;

    public string Status =>
        IsFinished ? "Finished"
        : Serie.Races.Count == 0 ? "Empty"
        : _dates.Count > 0 && Repository.Models.Output.Serie.IsActiveBetween(_dates[0], _dates[^1]) ? "Running"
        : _dates.Count > 0 && _dates[^1] < DateTime.Now || HasStarted ? "Incomplete"
        : "Upcoming";

    /// <summary>Running, or still to come.</summary>
    public bool IsCurrent => Status is "Running" or "Upcoming";

    public string Period => _dates.Count == 0 ? "No dates yet" : $"{Month(_dates[0])} – {Month(_dates[^1])}";

    public bool HasResults(Race race) => _racesWithResults.Contains(race.Id);

    public SerieDriver? GetWinner(Race race) => Serie.Participants.FirstOrDefault(p => p.Results.Any(r => r.RaceId == race.Id && r.Position == 1));

    private static string Month(DateTime date) => date.ToString("MMMM yyyy", CultureInfo.InvariantCulture);
}
