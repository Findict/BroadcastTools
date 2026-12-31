namespace BroadcastTools.Repository.Models.Create;

public class CreateSeriesModel
{
    public string Title { get; set; }
    
    public string ShortName { get; set; }

    public int DroppedRaces { get; set; }

    public int? LogoId { get; set; }
}