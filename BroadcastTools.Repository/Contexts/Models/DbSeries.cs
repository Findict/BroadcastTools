using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbSeries
    {
        public int Id { get; set; }

        public string? Title { get; set; }

        public string? ShortName { get; set; }
        
        public int DroppedRaces { get; set; }

        public int? LogoId { get; set; }

        public DbLogo? Logo { get; set; }
        
        public List<DbSeriesEntry> Entries { get; set; }
        
        public List<DbRace> Races { get; set; }
        
        public List<DbTeam> Teams { get; set; }
    }
}