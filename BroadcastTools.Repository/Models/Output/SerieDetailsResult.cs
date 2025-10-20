namespace BroadcastTools.Repository.Models.Output;

public class SerieDetails
{
    public int Id { get; set; }

    public string? Title { get; set; }

    public string? ShortName { get; set; }

    public List<Race> Races { get; set; }
    
    public List<SerieDriver> Participants { get; set; }
    
    public List<DriverResult> Results { get; set; }
    
    public List<Team> Teams { get; set; }
}