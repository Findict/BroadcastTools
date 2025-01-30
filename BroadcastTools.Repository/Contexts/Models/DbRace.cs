using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbRace
    {
        public int Id { get; set; }

        public int RoundNumber { get; set; }

        public required string Title { get; set; }

        public int Laps { get; set; }
    }
}