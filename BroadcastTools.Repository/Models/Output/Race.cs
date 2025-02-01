namespace BroadcastTools.Repository.Models.Output
{
    public class Race
    {
        public int Id { get; set; }

        public int RoundNumber { get; set; }

        public required string Title { get; set; }

        public int Laps { get; set; }

        public string? FlagCode { get; set; }

        public List<PositionPoints>? Scoring { get; set; }
    }
}