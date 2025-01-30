using BroadcastTools.RaceInfo.Constants;

namespace BroadcastTools.RaceInfo.ViewModels
{
    internal class DriverDropItemViewModel
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public string Column { get; set; } = DriverStateColumn.NotPresent;

        public string? FlagCode { get; set; }

        public string InitialTeamColor { get; set; }

        public string TeamColor { get; set; }

        public int? LeaguePosition { get; set; }

        public bool IsReserveDriver { get; set; }

        public int? Index { get; set; }

        public int? Position => Index == null ? null : Index.Value + 1;
    }
}