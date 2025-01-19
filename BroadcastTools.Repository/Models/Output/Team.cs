namespace BroadcastTools.Repository.Models.Output
{
    public class Team
    {
        public int Id { get; internal set; }
        
        public string? Name { get; internal set; }
        
        public string? Color { get; internal set; }

        public string? FlagCode { get; internal set; }
    }
}