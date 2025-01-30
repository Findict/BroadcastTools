using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbScoring
    {
        public int Id { get; set; }

        public int Position { get; set; }

        public int Points { get; set; }
    }
}