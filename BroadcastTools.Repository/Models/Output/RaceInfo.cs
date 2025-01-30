namespace BroadcastTools.Repository.Models.Output
{
    public class RaceInfo
    {
        public int Id { get; set; }

        public int RoundNumber { get; set; }

        public required string Title { get; set; }

        public int Laps { get; set; }
    }
}