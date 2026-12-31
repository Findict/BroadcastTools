using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public enum SummaryTable
    {
        RaceResult,
        DriverStandings,
        TeamStandings
    }

    /// <summary>
    /// What the championship summary shows. Made when the summary opens, so other graphics can't change it while it scrolls.
    /// </summary>
    public class ChampionshipSummaryViewModel
    {
        // More races don't fit next to the tables.
        private const int _maxCalendarRaces = 12;

        public string? SeriesName { get; private init; }

        /// <summary>The race whose result is shown.</summary>
        public Race? ResultRace { get; private init; }

        /// <summary>The last race that counts for the standings.</summary>
        public Race? LastRace { get; private init; }

        public List<SummaryResult> Results { get; private init; } = [];

        public List<SerieDriver> Drivers { get; private init; } = [];

        public List<Team> Teams { get; private init; } = [];

        /// <summary>All races, or the ones around the current race in a long season.</summary>
        public List<Race> Calendar { get; private init; } = [];

        public int? CurrentRaceId { get; private init; }

        /// <summary>The tables to show, one after the other. Empty ones are left out.</summary>
        public List<SummaryTable> Tables => Enum.GetValues<SummaryTable>().Where(t => GetRowCount(t) > 0).ToList();

        public string? FastestLapDriverName => Results.FirstOrDefault(r => r.Result.FastestLap)?.Driver?.Name;

        public int GetRowCount(SummaryTable table) => table switch
        {
            SummaryTable.RaceResult => Results.Count,
            SummaryTable.DriverStandings => Drivers.Count,
            SummaryTable.TeamStandings => Teams.Count,
            _ => 0,
        };

        // The same texts as on the regular screens, without the name of the series: that is already above the calendar.

        public string? GetTitle(SummaryTable table) => table switch
        {
            SummaryTable.RaceResult => ResultRace?.Title,
            _ when LastRace != null => LastRace.Title,
            SummaryTable.TeamStandings => "Team Standings",
            _ => "Standings",
        };

        public string GetSubtitle(SummaryTable table) => table switch
        {
            SummaryTable.RaceResult => $"Round {ResultRace?.RoundNumber}, after {ResultRace?.Laps} Laps",
            _ when LastRace == null => "Before the first Round",
            SummaryTable.TeamStandings => $"Team Standings, after Round {LastRace.RoundNumber}",
            _ => $"Standings, after Round {LastRace.RoundNumber}",
        };

        public static ChampionshipSummaryViewModel Create(BroadcastPageViewModel viewModel)
        {
            var races = viewModel.Races.OrderBy(r => r.RoundNumber).ThenBy(r => r.StartTime).ToList();
            var completedRaceIds = viewModel.DriverResults.SelectMany(d => d.Results).Select(r => r.RaceId).ToHashSet();
            var completedRaces = races.Where(r => completedRaceIds.Contains(r.Id)).ToList();
            var lastRace = completedRaces.LastOrDefault();

            // Before the race there is no result for the selected race yet, so show the previous one.
            var resultRace = completedRaces.FirstOrDefault(r => r.Id == viewModel.Race?.Id) ?? lastRace;
            var currentRaceId = viewModel.Race?.Id ?? resultRace?.Id;

            var drivers = viewModel.Drivers?.Select(d => d.Driver).OfType<SerieDriver>().ToList() ?? [];

            return new ChampionshipSummaryViewModel
            {
                SeriesName = viewModel.SeriesName,
                ResultRace = resultRace,
                LastRace = lastRace,
                Results = viewModel.DriverResults
                    .SelectMany(d => d.Results.Where(r => r.RaceId == resultRace?.Id).Select(r => new SummaryResult(
                        drivers.FirstOrDefault(driver => driver.DriverId == d.DriverId),
                        viewModel.Teams.FirstOrDefault(t => t.Id == r.TeamId),
                        r)))
                    .OrderBy(r => r.Result.Position)
                    .ToList(),
                Drivers = drivers.Where(d => d.RacesDone > 0 || d.Team != null).OrderBy(d => d.Position).ToList(),
                Teams = viewModel.Teams.OrderBy(t => t.Position).ToList(),
                Calendar = GetRacesAroundCurrent(races, currentRaceId),
                CurrentRaceId = currentRaceId,
            };
        }

        private static List<Race> GetRacesAroundCurrent(List<Race> races, int? currentRaceId)
        {
            var currentIndex = races.FindIndex(r => r.Id == currentRaceId);
            var firstIndex = Math.Clamp(currentIndex - _maxCalendarRaces / 2, 0, Math.Max(races.Count - _maxCalendarRaces, 0));

            return races.Skip(firstIndex).Take(_maxCalendarRaces).ToList();
        }
    }

    public record SummaryResult(SerieDriver? Driver, Team? Team, DriverResult Result)
    {
        /// <summary>Or disqualified.</summary>
        public bool IsDnf => Result.Status == DriverStateColumn.Dnf || Result.IsDisqualified;

        public bool IsReserveDriver => Driver?.Team == null;
    }
}
