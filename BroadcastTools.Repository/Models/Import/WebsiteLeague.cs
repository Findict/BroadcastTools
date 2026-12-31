namespace BroadcastTools.Repository.Models.Import;

/// <summary>Everything the website knows, in the form in which it sends it. All ids are those of the website.</summary>
public record WebsiteLeague(
    List<WebsiteSeason> Seasons,
    List<WebsiteRace> Races,
    List<WebsiteTeam> Teams,
    List<WebsiteDriver> Drivers,
    List<WebsiteEntry> Entries,
    List<WebsiteResult> Results,
    List<WebsiteScoringTable> ScoringTables,
    List<WebsiteLogo> Logos,
    List<WebsiteFinalPosition>? FinalPositions = null)
{
    /// <summary>Whether it is all there. An answer with another shape leaves lists empty.</summary>
    public bool IsComplete => Seasons is { Count: > 0 } && Races != null && Teams != null && Drivers != null && Entries != null && Results != null && ScoringTables != null && Logos != null;
}

public record WebsiteSeason(int Id, string Title, string? ShortName, int DroppedRaces, int? LogoId);

public record WebsiteRace(int Id, int SeasonId, string Title, int? RoundNumber, string? FlagCode, int? Laps, string? StartTime, int? ScoringTableId);

public record WebsiteTeam(int Id, int SeasonId, string Name, string? Color, string? FlagCode, int? LogoId);

public record WebsiteDriver(int Id, string Name, string? Nickname, string? FlagCode);

public record WebsiteEntry(int SeasonId, int DriverId, int? DriverNumber, int? TeamId);

/// <param name="Position">On track.</param>
/// <param name="Status">"finished" or "dnf".</param>
public record WebsiteResult(int RaceId, int DriverId, int Position, string Status, bool FastestLap, int? TeamId);

/// <summary>Where a driver ended up according to the stewards. Only there for races of which they changed the order.</summary>
/// <param name="IsDisqualified">Then the position is behind everyone else, and gives no points.</param>
public record WebsiteFinalPosition(int RaceId, int DriverId, int Position, bool IsDisqualified = false);

/// <param name="Points">Of each position, the winner first.</param>
public record WebsiteScoringTable(int Id, string Name, int FastestLapPoints, List<int> Points);

/// <param name="Version">Changes with the image.</param>
public record WebsiteLogo(int Id, string Name, string? Description, string Version);
