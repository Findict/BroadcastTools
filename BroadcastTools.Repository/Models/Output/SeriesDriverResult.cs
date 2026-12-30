namespace BroadcastTools.Repository.Models.Output;

public class SeriesDriverResult
{
    public int DriverId { get; set; }
    public int? DriverNumber { get; set; }
    public int? TeamId { get; set; }
    public string? Name { get; set; }
    public string? FlagCode { get; set; }
    public Team? Team { get; set; }
}