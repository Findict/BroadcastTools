using BroadcastTools.Repository.Contexts.Models;

namespace BroadcastTools.Repository.Models.Create;

public class CreateSeriesRaceModel
{
    public int SeriesId { get; set; }
    
    public string Title { get; set; }
    
    public int? RoundNumber { get; set; }
    
    public int? Laps { get; set; }
    
    public string? FlagCode { get; set; }
    
    public int? ScoringTableId { get; set; }

    public DateTime? StartTime { get; set; }
}