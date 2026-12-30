namespace BroadcastTools.Repository.Models.Create;

public class CreateSeriesDriverModel
{
    public int SeriesId { get; set; }
    
    public int DriverId { get; set; }
    
    public int? TeamId { get; set; }
    
    public int? DriverNumber { get; set; }
}