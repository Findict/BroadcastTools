namespace BroadcastTools.Repository.Models.Output;

public class ScoringTable
{
    public int Id { get; set; }
        
    public string? Name { get; set; }

    public int FastestLapPoints { get; set; }

    public List<PositionPoints>? Table { get; set; }
}