namespace BroadcastTools.Repository.Models.Output;

public class ScoringTableSummaryResult
{
    public int Id { get; set; }
    public string Name { get; set; }

    public int FastestLapPoints { get; set; }

    /// <summary>The points per position, starting with the winner.</summary>
    public List<int> Points { get; set; } = [];

    /// <summary>The series with races that use it, the latest first.</summary>
    public List<ScoringTableSeries> Series { get; set; } = [];
}

public record ScoringTableSeries(string Name, int Races);
