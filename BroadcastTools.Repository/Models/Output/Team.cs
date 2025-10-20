using BroadcastTools.Repository.Contexts.Models;

namespace BroadcastTools.Repository.Models.Output
{
    public class Team
    {
        public Team() { }

        internal Team(DbTeam dbTeam)
        {
            Id = dbTeam.Id;
            Name = dbTeam.Name;
            Color = dbTeam.Color;
            FlagCode = dbTeam.FlagCode;
        }
        
        public int Id { get; set; }
        
        public string? Name { get; set; }
        
        public string? Color { get; set; }

        public string? FlagCode { get; set; }

        public int? Position { get; set; }
        
        public int? Points { get; set; }
    }
}