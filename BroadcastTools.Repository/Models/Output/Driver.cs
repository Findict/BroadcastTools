namespace BroadcastTools.Repository.Models.Output
{
    public class Driver
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public string? FlagCode { get; set; }

        /// <summary>The name this driver uses in the game.</summary>
        public string? GameName { get; set; }

        /// <summary>What they are called besides their name, like "The Bullet".</summary>
        public string? Nickname { get; set; }
    }
}