using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastPageViewModel
    {
        public BroadcastAnimationItemViewModel SingleDriverElement { get; set; } = new(BroadcastAnimationTypes.AutomaticFade);

        public PagedBroadcastAnimationItemViewModel StandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel LeaderboardElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Count() ?? 0);

        public int? FastestLapDriverId { get; set; }

        public SingleDriverViewModel? ActiveDriver { get; set; }

        public List<SingleDriverViewModel>? Drivers { get; set; }

        public LeaderboardViewModel? Leaderboard { get; set; }

        public StandingsViewModel? Standings { get; set; }

        internal void UpdateValues(RaceInfoSignalModel driverInfo)
        {
            ActiveDriver = driverInfo.ActiveDriverId == null ? null : driverInfo.Drivers?.FirstOrDefault(d => d.Driver != null && d.Driver.Id == driverInfo.ActiveDriverId);
            Drivers = driverInfo.Drivers;
            FastestLapDriverId = driverInfo.FastestLapDriverId;
        }
    }
}
