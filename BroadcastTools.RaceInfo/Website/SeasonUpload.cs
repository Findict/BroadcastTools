using System.Globalization;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.Website;

/// <summary>Everything about one season, in the form that the website expects. All ids are those of this app.</summary>
public record SeasonUpload(
    UploadSeason Season,
    List<UploadScoringTable> ScoringTables,
    List<UploadLogo> Logos,
    List<UploadTeam> Teams,
    List<UploadDriver> Drivers,
    List<UploadEntry> Entries,
    List<UploadRace> Races)
{
    /// <summary>The version of the website that the changes were looked at with. Without one it only tells what would change.</summary>
    public int? Version { get; init; }

    /// <param name="results">Of every race in this season, including those of drivers who are no longer in it.</param>
    /// <param name="drivers">All drivers, or at least everyone in this season.</param>
    /// <param name="logos">All logos, or at least those of the season and its teams.</param>
    public static SeasonUpload Create(SerieDetails serie, IReadOnlyCollection<RaceRecord> results, IEnumerable<Driver> drivers, IEnumerable<Logo> logos)
    {
        var driverIds = serie.Participants.Select(p => p.DriverId).Concat(results.Select(r => r.Driver.Id)).ToHashSet();
        var teamIds = serie.Teams.Select(t => t.Id).ToHashSet();
        var logoIds = serie.Teams.Select(t => t.LogoId).Append(serie.LogoId).ToHashSet();

        return new SeasonUpload(
            new UploadSeason(serie.Id, serie.Title, Text(serie.ShortName), serie.DroppedRaces, serie.LogoId),
            [.. serie.Races.Select(r => r.ScoringTable).OfType<ScoringTable>().DistinctBy(t => t.Id).Select(t => new UploadScoringTable(t.Id, t.Name, t.FastestLapPoints, GetPoints(t)))],
            [.. logos.Where(l => logoIds.Contains(l.Id)).Select(l => new UploadLogo(l.Id, l.Name, Text(l.Description)))],
            [.. serie.Teams.Select(t => new UploadTeam(t.Id, t.Name, Text(t.Color), Text(t.FlagCode), t.LogoId))],
            [.. drivers.Where(d => driverIds.Contains(d.Id)).Select(d => new UploadDriver(d.Id, d.Name, Text(d.Nickname), Text(d.FlagCode)))],
            [.. serie.Participants.Select(p => new UploadEntry(p.DriverId, p.DriverNumber, p.Team?.Id))],
            [.. serie.Races.Select(r => new UploadRace(
                r.Id, r.Title, r.RoundNumber, Text(r.FlagCode), r.Laps is > 0 ? r.Laps : null,
                r.StartTime?.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
                r.ScoringTable?.Id,
                [.. results
                    .Where(x => x.Race.Id == r.Id && x.Result.Status != DriverStateColumn.NotPresent)
                    .OrderBy(x => x.Result.TrackPosition)
                    .Select(x => new UploadResult(
                        x.Driver.Id,
                        x.Result.TrackPosition,
                        x.Result.Status == DriverStateColumn.Dnf ? "dnf" : "finished",
                        x.Result.FastestLap,
                        x.Result.TeamId is { } teamId && teamIds.Contains(teamId) ? teamId : null))]))]);
    }

    /// <summary>The points of each position, the winner first.</summary>
    private static List<int> GetPoints(ScoringTable table)
    {
        var points = table.Table?.Where(p => p.Position > 0).ToDictionary(p => p.Position, p => p.Points) ?? [];

        return [.. Enumerable.Range(1, points.Count == 0 ? 0 : points.Keys.Max()).Select(position => points.GetValueOrDefault(position))];
    }

    private static string? Text(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public record UploadSeason(int Id, string? Title, string? ShortName, int DroppedRaces, int? LogoId);

public record UploadScoringTable(int Id, string? Name, int FastestLapPoints, List<int> Points);

/// <param name="Image">Only needed for a logo that the website doesn't have yet.</param>
public record UploadLogo(int Id, string Name, string? Description, byte[]? Image = null);

public record UploadTeam(int Id, string? Name, string? Color, string? FlagCode, int? LogoId);

public record UploadDriver(int Id, string? Name, string? Nickname, string? FlagCode);

public record UploadEntry(int DriverId, int? DriverNumber, int? TeamId);

public record UploadRace(int Id, string? Title, int? RoundNumber, string? FlagCode, int? Laps, string? StartTime, int? ScoringTableId, List<UploadResult> Results);

public record UploadResult(int DriverId, int Position, string Status, bool FastestLap, int? TeamId);
