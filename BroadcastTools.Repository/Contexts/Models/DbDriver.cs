using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbDriver
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public int? DriverNumber { get; set; }

        public string? FlagCode { get; set; }

        public int? TeamId { get; set; }

        public DbTeam? Team { get; set; }

        public List<DbDriverResult> Results { get; set; }
    }
}