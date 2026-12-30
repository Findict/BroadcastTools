namespace BroadcastTools.Repository.Models.Create;

public class CreateSeriesTeamModel
{
    public int SeriesId { get; set; }
    
    public string? Name { get; set; }
    
    public string? FlagCode { get; set; }
    
    public string? Color { get; set; }

    public int? LogoId { get; set; }

    public int? CarSpecId { get; set; }
}