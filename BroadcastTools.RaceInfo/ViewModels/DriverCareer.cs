using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>Everything a driver did, over all series.</summary>
/// <param name="results">All their results.</param>
/// <param name="series">The series they are in, the latest first.</param>
public class DriverCareer(IReadOnlyList<RaceRecord> results, IEnumerable<SeriesProgress> series, int driverId)
{
    public IReadOnlyList<DriverSeason> Seasons { get; } = [.. series.Select(s => new DriverSeason(s, driverId, [.. results.Where(r => r.Race.SeriesId == s.Serie.Id).OrderBy(r => r.Race.RoundNumber)]))];

    public int Races => results.Count;

    public int Titles => Seasons.Count(s => s.IsChampion);

    public int Wins => results.Count(r => r.Result.Position == 1);

    public int Podiums => results.Count(r => r.Result.Position is >= 1 and <= 3);

    public int FastestLaps => results.Count(r => r.Result.FastestLap);

    public int Retirements => results.Count(r => r.Result.Status == DriverStateColumn.Dnf);

    public int Points => results.Sum(r => r.Result.Points);

    /// <summary>The best position they reached, null as long as they never finished.</summary>
    public int? BestFinish => results.Where(r => r.Result.Status != DriverStateColumn.Dnf).Min(r => (int?)r.Result.Position);

    public double? AverageFinish => results.Where(r => r.Result.Status != DriverStateColumn.Dnf).Average(r => (double?)r.Result.Position);

    public string? WinRate => Wins == 0 ? null : $"{Math.Round(100.0 * Wins / Races)}%";
}

/// <summary>One series of a driver.</summary>
public class DriverSeason(SeriesProgress progress, int driverId, IReadOnlyList<RaceRecord> results)
{
    public SeriesProgress Progress { get; } = progress;

    public IReadOnlyList<RaceRecord> Results { get; } = results;

    /// <summary>Null when they have been taken out of the series.</summary>
    public SerieDriver? Entry { get; } = progress.Serie.Participants.FirstOrDefault(p => p.DriverId == driverId);

    public bool IsChampion => Progress.IsFinished && Entry is { RacesDone: > 0, Position: 1 };
}
