namespace BroadcastTools.Repository.Models.Edit;

public class EditSeriesModel
{
    public int? Id { get; set; }
    
    public string Title { get; set; }
    
    public string ShortName { get; set; }

    public int DroppedRaces { get; set; }

    public int? LogoId { get; set; }
}