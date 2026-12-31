using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastPageViewModel
    {
        public BroadcastAnimationItemViewModel SingleDriverElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);
        
        /// <summary>The info card at the side, which can be on air together with the small one.</summary>
        public BroadcastAnimationItemViewModel DriverCardElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public BroadcastAnimationItemViewModel PressConferenceElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public BroadcastAnimationItemViewModel RaceWinnerElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);
        
        public BroadcastAnimationItemViewModel ChampionshipWinnerElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public PagedBroadcastAnimationItemViewModel StandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.StandingsDrivers.Count);
        
        public PagedBroadcastAnimationItemViewModel TeamsStandingsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.StandingsTeams.Count);
        
        public PagedBroadcastAnimationItemViewModel RaceResultsElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.ResultDrivers.Count);
        
        public PagedBroadcastAnimationItemViewModel StartingGridElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.GridDrivers.Count);

        public PagedBroadcastAnimationItemViewModel TeamDriversElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 6, vm => vm.RaceTeams.Count);
        
        public PagedBroadcastAnimationItemViewModel DriverScoringTableElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle, 12, vm => vm.StandingsDrivers.Count);
        
        public BroadcastAnimationItemViewModel CalendarElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public BroadcastAnimationItemViewModel SafetyCarElement { get; set; } = new(BroadcastAnimationTypes.ManualToggle);

        public ChampionshipSummaryAnimationItemViewModel ChampionshipSummaryElement { get; set; } = new();
        
        public Race? Race { get; set; }

        public string? SeriesName { get; set; }

        /// <summary>For the graphics with a logo, as CSS.</summary>
        public string SeriesLogoStyle { get; private set; } = "--series-logo: none;";

        public int? FastestLapDriverId { get; set; }

        public SingleDriverViewModel? ActiveDriver { get; set; }

        public DriverCardViewModel? DriverCard { get; set; }

        public List<SingleDriverViewModel>? Drivers { get; set; }

        public List<Team> Teams { get; set; } = new();

        public List<Race> Races { get; set; } = new();

        public List<DriverResults> DriverResults { get; set; } = new();

        // Titles of the graphics, shared by all styles.

        public string RaceTitle => $"{SeriesName} {Race?.Title}";

        public string ResultsSubtitle => $"Round {Race?.RoundNumber}, after {Race?.Laps} Laps";

        public string StandingsSubtitle => $"Standings, after Round {Race?.RoundNumber}";

        public string TeamStandingsSubtitle => $"Team Standings, after Round {Race?.RoundNumber}";

        public string ScoringTableSubtitle => $"Results, after Round {Race?.RoundNumber}";

        // What the graphics show, in order. Shared by all styles and used for the number of pages.

        /// <summary>Drivers in the championship: everyone with a seat, and reserves who have raced.</summary>
        public List<SingleDriverViewModel> StandingsDrivers => Drivers?
            .Where(d => d.Driver?.RacesDone > 0 || d.Driver?.Team != null)
            .OrderBy(d => d.Driver?.Position)
            .ToList() ?? [];

        public List<SingleDriverViewModel> GridDrivers => Drivers?.Where(d => d.IsDriving).OrderBy(d => d.Position).ToList() ?? [];

        public List<SingleDriverViewModel> ResultDrivers => Drivers?.Where(d => d.IsDriving || d.IsDnf).OrderBy(d => d.Position).ToList() ?? [];

        public List<SingleDriverViewModel> PressConferenceDrivers => GridDrivers.Take(5).ToList();

        public List<Team> StandingsTeams => Teams.OrderBy(t => t.Position).ToList();

        /// <summary>Teams taking part in this race. A team with more than two drivers is listed again for the others.</summary>
        public List<RaceTeamViewModel> RaceTeams => StandingsTeams
            .SelectMany(t => ResultDrivers.Where(d => d.LiveTeam?.Id == t.Id).Chunk(2).Select(drivers => new RaceTeamViewModel(t, drivers)))
            .ToList();

        public SingleDriverViewModel? RaceWinner => GridDrivers.FirstOrDefault(d => d.Position == 1);

        public SingleDriverViewModel? Champion => Drivers?.FirstOrDefault(d => d.Driver?.Position == 1);

        public SingleDriverViewModel? FastestLapDriver => Drivers?.FirstOrDefault(HasFastestLap);

        public bool HasFastestLap(SingleDriverViewModel driver) => FastestLapDriverId != null && driver.Driver?.DriverId == FastestLapDriverId;

        /// <summary>Points for the current race, before its results are submitted.</summary>
        public int GetRacePoints(SingleDriverViewModel driver)
        {
            var positionPoints = Race?.ScoringTable?.Table?.FirstOrDefault(s => s.Position == driver.Position)?.Points ?? 0;
            var fastestLapPoints = HasFastestLap(driver) ? Race?.ScoringTable?.FastestLapPoints ?? 0 : 0;

            return positionPoints + fastestLapPoints;
        }

        public DriverResult? GetSeasonResult(SingleDriverViewModel driver, Race race) => DriverResults
            .FirstOrDefault(r => r.DriverId == driver.Driver?.DriverId)?.Results
            .FirstOrDefault(r => r.RaceId == race.Id);

        private IEnumerable<IAnimationItemViewModel> Elements =>
        [
            SingleDriverElement, PressConferenceElement, RaceWinnerElement, ChampionshipWinnerElement, StandingsElement,
            TeamsStandingsElement, RaceResultsElement, StartingGridElement, TeamDriversElement, DriverScoringTableElement,
            CalendarElement, SafetyCarElement, ChampionshipSummaryElement, DriverCardElement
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
            viewModel.ChampionshipSummaryElement.Summary = ChampionshipSummaryViewModel.Create(viewModel);

            foreach (var element in viewModel.Elements)
            {
                element.ShowForWarmUp();
            }

            return viewModel;
        }

        internal void UpdateValues(RaceInfoSignalModel driverInfo)
        {
            SeriesName = driverInfo.SeriesName;
            SeriesLogoStyle = $"--series-logo: {(driverInfo.SeriesLogoUrl == null ? "none" : $"url('/{driverInfo.SeriesLogoUrl}')")};";
            ActiveDriver = driverInfo.ActiveDriverId == null ? null : driverInfo.Drivers?.FirstOrDefault(d => d.Driver != null && d.Driver.DriverId == driverInfo.ActiveDriverId);
            Drivers = driverInfo.Drivers;

            // Other graphics come without one, and shouldn't empty the card while it is on air.
            if (driverInfo.DriverCard != null) DriverCard = driverInfo.DriverCard;

            FastestLapDriverId = driverInfo.FastestLapDriverId;
            Race = driverInfo.Race;
            Teams = driverInfo.Teams;
            Races = driverInfo.Races;
            DriverResults = driverInfo.Results;
        }
    }
}
