using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey(nameof(TableId), nameof(Position))]
    internal class DbScoring
    {
        public int TableId { get; set; }

        public int Position { get; set; }

        public int Points { get; set; }
        
        public DbScoringTable ScoringTable { get; set; }
    }
}