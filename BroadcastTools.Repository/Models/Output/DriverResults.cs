namespace BroadcastTools.Repository.Models.Output
{
    public class DriverResults
    {
        public int DriverId { get; set; }

        public List<DriverResult> Results { get; set; } = new();
    }
}
