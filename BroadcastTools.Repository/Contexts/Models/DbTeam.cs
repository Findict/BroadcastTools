using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbTeam
    {
        public int Id { get; set; }
        
        public int SeriesId { get; set; }

        public int? CarSpecId { get; set; }

        public string? Name { get; set; }

        public string? FlagCode { get; set; }

        public string? Color { get; set; }

        public int? LogoId { get; set; }

        public List<DbSeriesEntry>? Entries { get; set; }
        
        public List<DbDriverResult>? DriverResults { get; set; }
        
        public DbSeries Series { get; set; }

        public DbCarSpec? CarSpec { get; set; }

        public DbLogo? Logo { get; set; }
    }
}