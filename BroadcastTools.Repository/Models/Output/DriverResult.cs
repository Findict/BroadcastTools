namespace BroadcastTools.Repository.Models.Output
{
    public class DriverResult
    {
        public int RaceId { get; set; }

        public int? TeamId { get; set; }

        /// <summary>The position that counts, which is the one of the stewards when they changed the order.</summary>
        public int Position { get; set; }

        /// <summary>Only for what has to know how it was on track, such as race control.</summary>
        public int TrackPosition { get; set; }

        /// <summary>By the stewards. The position is behind everyone else then, and gives no points.</summary>
        public bool IsDisqualified { get; set; }
        
        public int Points { get; set; }

        public bool FastestLap { get; set; }

        public string Status { get; set; } = string.Empty;
    }
}
