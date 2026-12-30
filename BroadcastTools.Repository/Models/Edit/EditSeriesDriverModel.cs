namespace BroadcastTools.Repository.Models.Edit;

public class EditSeriesDriverModel
{
    public int SeriesId { get; set; }
    
    public int DriverId { get; set; }
    
    public int? TeamId { get; set; }
    
    public int? DriverNumber { get; set; }
}