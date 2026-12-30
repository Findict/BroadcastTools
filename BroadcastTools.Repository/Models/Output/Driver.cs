namespace BroadcastTools.Repository.Models.Output
{
    public class Driver
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public string? FlagCode { get; set; }

        /// <summary>The names this driver uses in the game, in the order they were linked.</summary>
        public List<string> GameNames { get; set; } = [];

        /// <summary>What they are called besides their name, like "The Bullet".</summary>
        public string? Nickname { get; set; }

        public bool HasGameName(string gameName) => GameNames.Contains(gameName, StringComparer.OrdinalIgnoreCase);
    }
}