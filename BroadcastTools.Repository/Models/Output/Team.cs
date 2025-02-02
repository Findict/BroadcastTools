namespace BroadcastTools.Repository.Models.Output
{
    public class Team
    {
        public int Id { get; set; }
        
        public string? Name { get; set; }
        
        public string? ShortName { get; set; }

        public string? Color { get; set; }

        public string? FlagCode { get; set; }

        public int? Position { get; set; }
        
        public int? Points { get; set; }
    }
}