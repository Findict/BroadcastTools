namespace BroadcastTools.Repository.Models.Output;

public class ScoringTableResult
{
    public string Name { get; set; }
    
    public int FastestLapPoints { get; set; }
    
    public Dictionary<int, int> Scorings { get; set; }
}