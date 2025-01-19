namespace BroadcastTools.Repository.Models.Output
{
    public class Driver
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public int? DriverNumber { get; set; }

        public string? FlagCode { get; set; }

        public Team? Team { get; set; }
    }
}