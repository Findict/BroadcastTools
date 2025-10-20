using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey(nameof(DriverId), nameof(RaceId))]
    internal class DbDriverResult
    {
        public int DriverId { get; set; }
        
        public int RaceId { get; set; }

        public int? TeamId { get; set; }

        public bool HadFastestLap { get; set; }

        public int Position { get; set; }

        public required string Status { get; set; }

        public DbDriver Driver { get; set; }
        
        public DbRace Race { get; set; }
        
        public DbTeam Team { get; set; }
    }
}