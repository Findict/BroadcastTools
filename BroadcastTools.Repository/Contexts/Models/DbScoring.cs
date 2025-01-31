using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey(nameof(Table), nameof(Position))]
    internal class DbScoring
    {
        public int Table { get; set; }

        public int Position { get; set; }

        public int Points { get; set; }
    }
}