using BroadcastTools.Repository.Models.Output;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbCarSpec
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public string? Abbreviation { get; set; }

        public string? Color { get; set; }

        public List<DbTeam>? Teams { get; set; }
    }
}
