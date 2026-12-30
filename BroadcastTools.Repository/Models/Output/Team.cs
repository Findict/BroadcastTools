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
            LogoId = dbTeam.LogoId;
            LogoVersion = dbTeam.Logo?.Version;
            FlagCode = dbTeam.FlagCode;
            CarSpec = dbTeam.CarSpec == null ? null : new CarSpec(dbTeam.CarSpec);
        }
        
        public int Id { get; set; }
        
        public string? Name { get; set; }
        
        public string? Color { get; set; }

        public string? FlagCode { get; set; }
        
        public int? LogoId { get; set; }

        /// <summary>Changes with every new image, null when there is no logo.</summary>
        public string? LogoVersion { get; set; }

        public int? Position { get; set; }
        
        public int? Points { get; set; }

        public CarSpec? CarSpec { get; set; }
    }
}