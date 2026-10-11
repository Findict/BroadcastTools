using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey(nameof(Id))]
    internal class DbRace
    {
        public int Id { get; set; }
        
        public int? SeriesId { get; set; }

        public int? RoundNumber { get; set; }

        public string Title { get; set; }

        public int? Laps { get; set; }

        public int? ScoringTableId { get; set; }

        public string? FlagCode { get; set; }

        public DateTime? StartTime { get; set; }

        public DbSeries? Series { get; set; }
        
        [ForeignKey(nameof(ScoringTableId))]
        public DbScoringTable? ScoringTable { get; set; }
        
        public List<DbDriverResult>? Results { get; set; }
    }
}