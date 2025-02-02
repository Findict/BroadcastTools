using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastPageViewModel
    {
        public BroadcastAnimationItemViewModel SingleDriverElement { get; set; } = new(BroadcastAnimationTypes.AutomaticFade);

        public BroadcastAnimationItemViewModel RaceWinnerElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public PagedBroadcastAnimationItemViewModel StandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel TeamsStandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Teams?.Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel RaceResultsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Where(d => d.IsDriving || d.IsDnf).Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel StartingGridElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Where(d => d.IsDriving || d.IsDnf).Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel TeamDriversElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 6, vm => vm.Teams?.Count() ?? 0);
        
        public Race? Race { get; set; }

        public int? FastestLapDriverId { get; set; }

        public SingleDriverViewModel? ActiveDriver { get; set; }

        public List<SingleDriverViewModel>? Drivers { get; set; }

        public List<Team>? Teams { get; set; }

        internal void UpdateValues(RaceInfoSignalModel driverInfo)
        {
            ActiveDriver = driverInfo.ActiveDriverId == null ? null : driverInfo.Drivers?.FirstOrDefault(d => d.Driver != null && d.Driver.Id == driverInfo.ActiveDriverId);
            Drivers = driverInfo.Drivers;
            FastestLapDriverId = driverInfo.FastestLapDriverId;
            Race = driverInfo.Race;
            Teams = driverInfo.Teams;
        }
    }
}
