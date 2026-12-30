namespace BroadcastTools.Repository.Models.Edit
{
    public class EditDriverModel
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        /// <summary>Empty removes the flag, null keeps it.</summary>
        public string? FlagCode { get; set; }

        /// <summary>Empty removes the link with a name in the game, null keeps it.</summary>
        public string? GameName { get; set; }

        /// <summary>Empty removes the nickname, null keeps it.</summary>
        public string? Nickname { get; set; }
    }
}