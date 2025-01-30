using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbTeam
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public string? ShortName { get; set; }

        public string? FlagCode { get; set; }

        public string? Color { get; set; }

        public List<DbDriver>? Drivers { get; set; }
    }
}