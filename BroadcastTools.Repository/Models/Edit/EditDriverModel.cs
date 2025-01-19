namespace BroadcastTools.Repository.Models.Edit
{
    public class EditDriverModel
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public int? DriverNumber { get; set; }

        public string? FlagCode { get; set; }

        public int? TeamId { get; set; }
    }
}