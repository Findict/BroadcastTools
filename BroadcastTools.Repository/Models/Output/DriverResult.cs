namespace BroadcastTools.Repository.Models.Output
{
    public class DriverResult
    {
        public int RaceId { get; set; }

        public int? TeamId { get; set; }

        public int Position { get; set; }
        
        public int Points { get; set; }

        public bool FastestLap { get; set; }

        public string Status { get; set; } = string.Empty;
    }
}
