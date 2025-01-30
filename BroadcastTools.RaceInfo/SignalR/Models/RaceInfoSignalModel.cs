using BroadcastTools.RaceInfo.ViewModels;

namespace BroadcastTools.RaceInfo.SignalR.Models
{
    public class RaceInfoSignalModel
    {
        public List<SingleDriverViewModel> Drivers { get; set; } = new();

        public int? ActiveDriverId { get; set; }

        public LeaderboardViewModel Leaderboard { get; set; } = new();

        public StandingsViewModel Standings { get; set; } = new();

        public required string PopUpType { get; set; }
    }
}
