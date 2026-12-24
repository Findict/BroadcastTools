using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastPageViewModel
    {
        public BroadcastAnimationItemViewModel SingleDriverElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);
        
        public BroadcastAnimationItemViewModel PressConferenceElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public BroadcastAnimationItemViewModel RaceWinnerElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);
        
        public BroadcastAnimationItemViewModel ChampionshipWinnerElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public PagedBroadcastAnimationItemViewModel StandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Where(d => d.Driver.RacesDone > 0 || d.Driver.Team != null).Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel TeamsStandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Teams?.Count ?? 0);
        
        public PagedBroadcastAnimationItemViewModel RaceResultsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Where(d => d.IsDriving || d.IsDnf).Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel StartingGridElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Where(d => d.IsDriving).Count() ?? 0);

        public PagedBroadcastAnimationItemViewModel TeamDriversElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 6, vm => vm.Teams?.Where(t => vm.Drivers?.Any(d => (d.IsDriving || d.IsDnf) && d.LiveTeam?.Id == t.Id) ?? false).Count() ?? 0);
        
        public PagedBroadcastAnimationItemViewModel DriverScoringTableElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.Drivers?.Where(d => d.Driver.RacesDone > 0 || d.Driver.Team != null).Count() ?? 0);
        
        public BroadcastAnimationItemViewModel CalendarElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public BroadcastAnimationItemViewModel SafetyCarElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);
        
        public Race? Race { get; set; }

        public string? SeriesName { get; set; }

        public int? FastestLapDriverId { get; set; }

        public SingleDriverViewModel? ActiveDriver { get; set; }

        public List<SingleDriverViewModel>? Drivers { get; set; }

        public List<Team> Teams { get; set; } = new();

        public List<Race> Races { get; set; } = new();

        public List<DriverResults> DriverResults { get; set; } = new();

        private IEnumerable<IAnimationItemViewModel> Elements =>
        [
            SingleDriverElement, PressConferenceElement, RaceWinnerElement, ChampionshipWinnerElement, StandingsElement,
            TeamsStandingsElement, RaceResultsElement, StartingGridElement, TeamDriversElement, DriverScoringTableElement,
            CalendarElement, SafetyCarElement
        ];

        public bool IsOnAir => Elements.Any(e => e.IsActive);

        /// <summary>
        /// Creates a separate view model with every graphic showing. Drawing it once, invisibly, makes the browser load
        /// and draw all images up front instead of freezing during the first fade-in.
        /// </summary>
        internal static BroadcastPageViewModel CreateWarmUp(RaceInfoSignalModel driverInfo)
        {
            var viewModel = new BroadcastPageViewModel();
            viewModel.UpdateValues(driverInfo);
            viewModel.ActiveDriver = driverInfo.Drivers.FirstOrDefault();

            foreach (var element in viewModel.Elements)
            {
                element.ShowForWarmUp();
            }

            return viewModel;
        }

        internal void UpdateValues(RaceInfoSignalModel driverInfo)
        {
            SeriesName = driverInfo.SeriesName;
            ActiveDriver = driverInfo.ActiveDriverId == null ? null : driverInfo.Drivers?.FirstOrDefault(d => d.Driver != null && d.Driver.DriverId == driverInfo.ActiveDriverId);
            Drivers = driverInfo.Drivers;
            FastestLapDriverId = driverInfo.FastestLapDriverId;
            Race = driverInfo.Race;
            Teams = driverInfo.Teams;
            Races = driverInfo.Races;
            DriverResults = driverInfo.Results;
        }
    }
}
