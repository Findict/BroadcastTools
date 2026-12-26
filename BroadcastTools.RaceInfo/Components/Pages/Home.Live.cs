using BroadcastTools.Ams2;
using BroadcastTools.RaceInfo.Ams2;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    /// <summary>The part of the control page that follows the game.</summary>
    public partial class Home
    {
        private List<Driver> _drivers = [];
        private List<object?> _listState = [];

        [Inject]
        private LiveRace Live { get; set; } = default!;

        /// <summary>The order comes from the game, so changes by hand would be undone right away.</summary>
        private bool IsFollowingGame => Live.AutomaticOrder && Live.Current.Standings.Count > 0;

        private void OnLiveUpdated() => _ = InvokeAsync(() =>
        {
            // Twice a second, while the list only changes now and then.
            if (_disposed || !FollowGame()) return;

            RefreshDropContainer();
        });

        /// <summary>Puts the drivers in the order of the game.</summary>
        /// <returns>Whether anything has changed.</returns>
        private bool FollowGame()
        {
            var live = Live.Current;
            var present = live.Drivers.Select(d => FindDropItem(d.Name)).OfType<DriverDropItemViewModel>().ToHashSet();
            var onCamera = live.FocusedDriver == null ? null : FindDropItem(live.FocusedDriver);

            foreach (var item in _driverDropItems)
            {
                item.IsInSession = present.Contains(item);
                item.IsOnCamera = item == onCamera;
            }

            if (IsFollowingGame) ArrangeDrivers(live);

            var previousState = _listState;
            _listState = GetListState();

            return !_listState.SequenceEqual(previousState);
        }

        private void ArrangeDrivers(LiveSnapshot live)
        {
            var placed = live.Standings
                .Select(d => (Live: d, Item: FindDropItem(d.Name)))
                .Where(d => d.Item != null)
                .Select(d => (d.Live, Item: d.Item!))
                .ToList();

            Place(placed.Where(d => !d.Live.IsDnf).Select(d => d.Item), DriverStateColumn.Driving);
            Place(placed.Where(d => d.Live.IsDnf).Select(d => d.Item), DriverStateColumn.Dnf);
            Place(_driverDropItems.Except(placed.Select(d => d.Item)).OrderBy(d => d.LeaguePosition), DriverStateColumn.NotPresent);

            // Only a race has a fastest lap that counts. Without one, results can't be submitted either.
            _fastestLapDriver = live.StandingsAreFromRace
                ? placed.Where(d => d.Live.BestLap != null).OrderBy(d => d.Live.BestLap).FirstOrDefault().Item?.Id
                : null;
        }

        private static void Place(IEnumerable<DriverDropItemViewModel> items, string column)
        {
            foreach (var (i, item) in items.ToList().Index())
            {
                item.Column = column;
                item.Index = i;
            }
        }

        private DriverDropItemViewModel? FindDropItem(string gameName)
        {
            var driver = _drivers.FirstOrDefault(d => string.Equals(d.GameName, gameName, StringComparison.OrdinalIgnoreCase));

            return driver == null ? null : _driverDropItems.FirstOrDefault(d => d.Id == driver.Id);
        }

        private List<object?> GetListState() =>
            [
                .. _driverDropItems.OrderBy(d => d.Id).Select(d => (object)(d.Id, d.Column, d.Index, d.IsInSession, d.IsOnCamera)),
                _fastestLapDriver,
                IsFollowingGame,
            ];

        /// <summary>After linking a driver or adding one to the series.</summary>
        private async Task ReloadDrivers()
        {
            _drivers = await _driverProcessor.GetDrivers();

            if (_selectedSerie != null)
            {
                var raceId = _selectedRace?.Id;
                await OnSerieSelected(_selectedSerie.Id);
                _selectedRace = _selectedSerie.Races.FirstOrDefault(r => r.Id == raceId);
            }

            RefreshDropContainer();
        }

        /// <summary>Points out why the order from the game may not be the result of the race.</summary>
        private async Task<bool> ConfirmSubmit()
        {
            if (!IsFollowingGame) return true;

            var live = Live.Current;
            var warnings = new List<string>();

            if (live.IsRaceRunning) warnings.Add("Not everyone has finished yet.");
            if (!live.StandingsAreFromRace) warnings.Add("The order is not from a race.");

            var missing = live.Standings.Where(d => FindDropItem(d.Name) == null).Select(d => d.Name).ToList();
            if (missing.Count > 0) warnings.Add($"Missing from the results, because they are not linked or not in this series: {string.Join(", ", missing)}.");

            var withoutTeam = _driverDropItems
                .Where(d => d.Column != DriverStateColumn.NotPresent && d.LiveTeam == null)
                .Select(d => d.Name)
                .ToList();
            if (withoutTeam.Count > 0) warnings.Add($"No team chosen, so no team gets the points: {string.Join(", ", withoutTeam)}.");

            return warnings.Count == 0 || await DialogService.Confirm("Submit these results?", string.Join(" ", warnings), "Submit");
        }
    }
}
