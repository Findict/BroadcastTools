namespace BroadcastTools.RaceInfo.SignalR.Models
{
    public class DriverInfo
    {
        [InfoKey("driver-name")]
        public string? Name { get; set; }

        [InfoKey("driver-number")]
        public int? Number { get; set; }

        [InfoKey("driver-flag")]
        public string? Flag { get; set; }

        [InfoKey("driver-team")]
        public string? TeamName { get; set; }

        [InfoKey("driver-position")]
        public int? Position { get; set; }
    }
}
