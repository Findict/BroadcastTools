using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    internal class DriverDropItemViewModel
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public int? DriverNumber { get; set; }

        public string Column { get; set; } = DriverStateColumn.NotPresent;

        public string? FlagCode { get; set; }

        public string TeamColor { get; set; }

        public Team? LiveTeam { get; set; }

        public int LeaguePosition { get; set; }

        public int LeaguePoints { get; set; }

        public bool IsReserveDriver { get; set; }

        public int Index { get; set; }

        /// <summary>Whether this driver is in the game right now.</summary>
        public bool IsInSession { get; set; }

        public bool IsOnCamera { get; set; }

        public int Position => Index + 1;
    }
}