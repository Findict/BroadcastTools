using BroadcastTools.RaceInfo.SignalR.Models;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastPageViewModel
    {
        public BroadcastAnimationItemViewModel SingleDriverElement { get; set; } = new();

        public SingleDriverViewModel? ActiveDriver { get; set; }

        public List<SingleDriverViewModel>? Drivers { get; set; }

        public LeaderboardViewModel? Leaderboard { get; set; }

        public StandingsViewModel? Standings { get; set; }

        internal void UpdateValues(RaceInfoSignalModel driverInfo)
        {
            ActiveDriver = driverInfo.ActiveDriverId == null ? null : driverInfo.Drivers?.FirstOrDefault(d => d.Driver != null && d.Driver.Id == driverInfo.ActiveDriverId);
            Drivers = driverInfo.Drivers;
            Leaderboard = driverInfo.Leaderboard;
            Standings = driverInfo.Standings;
        }
    }
}
