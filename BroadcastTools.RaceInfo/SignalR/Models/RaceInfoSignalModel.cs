using BroadcastTools.RaceInfo.Components.Pages;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.SignalR.Models
{
    public class RaceInfoSignalModel
    {
        public List<SingleDriverViewModel> Drivers { get; set; } = new();

        public List<Team> Teams{ get; set; } = new();

        public int? ActiveDriverId { get; set; }

        public int? FastestLapDriverId { get; set; }

        public Race? Race { get; set; }

        public LeaderboardViewModel Leaderboard { get; set; } = new();

        public StandingsViewModel Standings { get; set; } = new();

        public required BroadcastPopupItem PopUpType { get; set; }
    }
}
