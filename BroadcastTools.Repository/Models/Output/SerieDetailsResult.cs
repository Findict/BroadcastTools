namespace BroadcastTools.Repository.Models.Output;

public class SerieDetails
{
    public int Id { get; set; }

    public string? Title { get; set; }

    public string? ShortName { get; set; }

    /// <summary>The number of results that don't count for a driver, starting with the worst.</summary>
    public int DroppedRaces { get; set; }

    public List<Race> Races { get; set; }
    
    public List<SerieDriver> Participants { get; set; }
    
    public List<DriverResult> Results { get; set; }
    
    public List<Team> Teams { get; set; }
}