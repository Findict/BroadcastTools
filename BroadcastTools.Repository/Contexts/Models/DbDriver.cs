using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbDriver
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public int? DriverNumber { get; set; }

        public string? FlagCode { get; set; }

        /// <summary>The names this driver uses in the game.</summary>
        public List<DbDriverGameName> GameNames { get; set; } = [];

        /// <summary>What they are called besides their name, like "The Bullet".</summary>
        public string? Nickname { get; set; }

        public List<DbDriverResult> Results { get; set; }
        
        public List<DbSeriesEntry> Entries { get; set; }
    }
}