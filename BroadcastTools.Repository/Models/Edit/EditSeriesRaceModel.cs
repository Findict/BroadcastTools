namespace BroadcastTools.Repository.Models.Edit;

public class EditSeriesRaceModel
{
    public int RaceId { get; set; }
    
    public int? SeriesId { get; set; }
    
    public string Title { get; set; }
    
    public int? RoundNumber { get; set; }
    
    public int? Laps { get; set; }
    
    public string? FlagCode { get; set; }
    
    public int? ScoringTableId { get; set; }
    public DateTime? StartTime { get; set; }
}