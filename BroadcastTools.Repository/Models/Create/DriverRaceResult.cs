namespace BroadcastTools.Repository.Processors.Interfaces
{
    public class DriverRaceResult
    {
        public int DriverId { get; set; }

        public int? TeamId { get; set; }

        public int Position { get; set; }

        public required string Status { get; set; }
    }
}