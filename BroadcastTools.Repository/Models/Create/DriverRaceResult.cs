namespace BroadcastTools.Repository.Models.Create
{
    public class DriverRaceResult
    {
        public int DriverId { get; set; }

        public int? TeamId { get; set; }

        public int Position { get; set; }

        public required string Status { get; set; }
    }
}