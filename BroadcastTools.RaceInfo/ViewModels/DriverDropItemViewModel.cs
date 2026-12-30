using BroadcastTools.Ams2;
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

        /// <summary>The name in the game, while they are in it.</summary>
        public string? GameName { get; set; }

        /// <summary>The pit stops and tyres, while they are in the game.</summary>
        public LiveCar? Car { get; set; }

        public int Position => Index + 1;
    }
}