using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>Everything a driver did, over all series.</summary>
/// <param name="results">All their results, the oldest first.</param>
/// <param name="series">The series they are in, the latest first.</param>
public class DriverCareer(Driver driver, IReadOnlyList<RaceRecord> results, IEnumerable<SeriesProgress> series)
{
    public Driver Driver { get; } = driver;

    public IReadOnlyList<RaceRecord> Results { get; } = results;

    public IReadOnlyList<DriverSeason> Seasons { get; } = [.. series.Select(s => new DriverSeason(s, driver.Id, [.. results.Where(r => r.Race.SeriesId == s.Serie.Id).OrderBy(r => r.Race.RoundNumber)]))];

    public int Races => Results.Count;

    public int Titles => Seasons.Count(s => s.IsChampion);

    public int Wins => Classified.Count(r => r.Result.Position == 1);

    public int Podiums => Classified.Count(r => r.Result.Position is >= 1 and <= 3);

    public int FastestLaps => Results.Count(r => r.Result.FastestLap);

    public int Retirements => Results.Count(r => r.Result.Status == DriverStateColumn.Dnf);

    public int Points => Results.Sum(r => r.Result.Points);

    public int PointsFinishes => Finishes.Count(r => r.Result.Points > 0);

    /// <summary>The first race in which they reached their best position, null as long as they never finished.</summary>
    public RaceRecord? BestResult => Finishes.MinBy(r => r.Result.Position);

    public double? AverageFinish => Finishes.Average(r => (double?)r.Result.Position);

    public RaceRecord? Debut => Results.Count == 0 ? null : Results[0];

    /// <summary>The finished season with the highest place in the championship.</summary>
    public DriverSeason? BestSeason => Seasons.Where(s => s.Progress.IsFinished && s.Entry is { RacesDone: > 0 }).MinBy(s => s.Entry!.Position);

    public string? WinRate => Wins == 0 ? null : $"{Math.Round(100.0 * Wins / Races)}%";

    private IEnumerable<RaceRecord> Classified => Results.Where(r => !r.Result.IsDisqualified);

    private IEnumerable<RaceRecord> Finishes => Classified.Where(r => r.Result.Status != DriverStateColumn.Dnf);

    public DriverSeason? GetSeason(RaceRecord record) => Seasons.FirstOrDefault(s => s.Progress.Serie.Id == record.Race.SeriesId);

    /// <summary>Null when the driver doesn't exist.</summary>
    public static async Task<DriverCareer?> Load(int driverId, IDriverProcessor drivers, IResultProcessor results, ISeriesProcessor allSeries)
    {
        if (await drivers.GetDriver(driverId) is not { } driver) return null;

        var records = await results.GetResults(driverId: driverId);
        var series = new List<SeriesProgress>();

        // One at a time, as they share a connection.
        foreach (var seriesId in await drivers.GetSeriesIds(driverId))
        {
            if (await allSeries.GetSerieAsync(seriesId) is { } serie) series.Add(new SeriesProgress(serie));
        }

        return new DriverCareer(driver, records, series);
    }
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
