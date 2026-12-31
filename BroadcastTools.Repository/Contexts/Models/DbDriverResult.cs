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

        /// <summary>The position on track.</summary>
        public int Position { get; set; }

        /// <summary>The position according to the stewards on the website, when they changed the order of the race.</summary>
        public int? FinalPosition { get; set; }

        /// <summary>By the stewards on the website. The final position is behind everyone else then, and gives no points.</summary>
        public bool IsDisqualified { get; set; }

        /// <summary>The position that counts. Not a column, so queries have to do this themselves.</summary>
        public int OfficialPosition => FinalPosition ?? Position;

        public required string Status { get; set; }

        public DbDriver Driver { get; set; }
        
        public DbRace Race { get; set; }
        
        public DbTeam Team { get; set; }
    }
}