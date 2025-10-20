using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("SeriesId", "DriverId")]
    internal class DbSeriesEntry
    {
        public int SeriesId { get; set; }

        public int DriverId { get; set; }

        public int? TeamId { get; set; }

        public int DriverNumber { get; set; }
        
        public DbDriver Driver { get; set; }
        
        public DbSeries Series { get; set; }
        
        public DbTeam? Team { get; set; }
    }
}