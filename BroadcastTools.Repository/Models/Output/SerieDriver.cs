namespace BroadcastTools.Repository.Models.Output;

public class SerieDriver
{
    public int DriverId { get; set; }

    public string? Name { get; set; }

    public int? DriverNumber { get; set; }
    
    public int Position { get; set; }
    
    public int Points { get; set; }
    
    public int DroppedPoints { get; set; }

    public string? FlagCode { get; set; }

    public int RacesDone { get; set; }

    public Team? Team { get; set; }
    
    public List<DriverResult> Results { get; set; }
}