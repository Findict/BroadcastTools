namespace BroadcastTools.Repository.Models.Edit
{
    public class EditDriverModel
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        /// <summary>Empty removes the flag, null keeps it.</summary>
        public string? FlagCode { get; set; }

        /// <summary>All names they use in the game, or null to keep them as they are. Whoever had one before loses it.</summary>
        public IReadOnlyList<string>? GameNames { get; set; }

        /// <summary>Empty removes the nickname, null keeps it.</summary>
        public string? Nickname { get; set; }
    }
}