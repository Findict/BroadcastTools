using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbDriverResult
    {
        public int Id { get; set; }

        public int DriverId { get; set; }

        public int? TeamId { get; set; }

        public int RaceId { get; set; }

        public bool HadFastestLap { get; set; }

        public int Position { get; set; }

        public required string Status { get; set; }

        public DbDriver Driver { get; set; }
    }
}