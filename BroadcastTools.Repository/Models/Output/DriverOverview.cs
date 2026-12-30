namespace BroadcastTools.Repository.Models.Output;

/// <summary>A driver with everything they did in all series.</summary>
public class DriverOverview : Driver
{
    public int Races { get; set; }

    /// <summary>The number of series they drove a race in.</summary>
    public int Seasons { get; set; }

    public int Wins { get; set; }

    public int Podiums { get; set; }

    public int FastestLaps { get; set; }

    public DateTime? LastRace { get; set; }

    /// <summary>The series they are in, the latest first.</summary>
    public List<DriverSeries> Series { get; set; } = [];
}

/// <param name="Name">The short name, or the title without one.</param>
public record DriverSeries(int Id, string Name, int? DriverNumber, Team? Team);
