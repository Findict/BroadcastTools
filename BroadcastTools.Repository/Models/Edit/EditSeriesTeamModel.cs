namespace BroadcastTools.Repository.Models.Edit;

public class EditSeriesTeamModel
{
    public int TeamId { get; set; }
    
    public int SeriesId { get; set; }
    
    public string? Name { get; set; }
    
    public string? FlagCode { get; set; }
    
    public string? Color { get; set; }

    public int? LogoId { get; set; }

    public int? CarSpecId { get; set; }
}