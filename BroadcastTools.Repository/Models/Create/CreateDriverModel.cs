namespace BroadcastTools.Repository.Models.Create
{
    public class CreateDriverModel
    {
        public string? Name { get; set; }

        public int? DriverNumber { get; set; }

        public string? FlagCode { get; set; }

        /// <summary>The names they use in the game. Whoever had one before loses it.</summary>
        public IReadOnlyList<string> GameNames { get; set; } = [];

        public string? Nickname { get; set; }

        /// <summary>Puts the driver in this series right away, with the number and the team.</summary>
        public int? SeriesId { get; set; }

        /// <summary>The team in the series. Without one it is a reserve driver.</summary>
        public int? TeamId { get; set; }
    }
}