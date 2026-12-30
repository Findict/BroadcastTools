namespace BroadcastTools.Repository.Models.Output;

/// <summary>What one driver did in one race.</summary>
public class RaceRecord
{
    public required Race Race { get; set; }

    public required Driver Driver { get; set; }

    /// <summary>The number in this series, null without one or when they are no longer in it.</summary>
    public int? DriverNumber { get; set; }

    /// <summary>The team they drove for in this race, which can differ from their regular team.</summary>
    public Team? Team { get; set; }

    public required DriverResult Result { get; set; }
}
