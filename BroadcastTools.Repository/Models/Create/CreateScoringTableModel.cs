namespace BroadcastTools.Repository.Models.Create;

public class CreateScoringTableModel
{
    public required string Name { get; set; }

    public int FastestLapPoints { get; set; }

    /// <summary>Points per finishing position, starting with the winner.</summary>
    public required List<int> Points { get; set; }
}
