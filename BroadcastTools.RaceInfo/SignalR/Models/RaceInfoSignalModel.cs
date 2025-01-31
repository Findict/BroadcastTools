using BroadcastTools.RaceInfo.Components.Pages;
using BroadcastTools.RaceInfo.ViewModels;

namespace BroadcastTools.RaceInfo.SignalR.Models
{
    public class RaceInfoSignalModel
    {
        public List<SingleDriverViewModel> Drivers { get; set; } = new();

        public int? ActiveDriverId { get; set; }

        public int? FastestLapDriverId { get; set; }

        public LeaderboardViewModel Leaderboard { get; set; } = new();

        public StandingsViewModel Standings { get; set; } = new();

        public required BroadcastPopupItem PopUpType { get; set; }
    }
}
