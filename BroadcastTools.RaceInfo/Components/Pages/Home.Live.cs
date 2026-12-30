using BroadcastTools.Ams2;
using BroadcastTools.RaceInfo.Ams2;
using BroadcastTools.RaceInfo.Components.Views;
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
            var present = new Dictionary<DriverDropItemViewModel, string>();
            var onCamera = live.FocusedDriver == null ? null : FindDropItem(live.FocusedDriver);

            foreach (var driver in live.Drivers)
            {
                if (FindDropItem(driver.Name) is { } item) present.TryAdd(item, driver.Name);
            }

            foreach (var item in _driverDropItems)
            {
                item.GameName = present.GetValueOrDefault(item);
                item.IsInSession = item.GameName != null;
                item.Car = item.GameName == null ? null : live.Cars.GetValueOrDefault(item.GameName);
                item.IsOnCamera = item == onCamera;
            }

            if (IsFollowingGame) ArrangeDrivers(live);

            var previousState = _listState;
            _listState = GetListState();

            return !_listState.SequenceEqual(previousState);
        }

        private void ArrangeDrivers(LiveSnapshot live)
        {
            var found = live.Standings
                .Select(d => (Live: d, Item: FindDropItem(d.Name)))
                .Where(d => d.Item != null)
                .Select(d => (d.Live, Item: d.Item!))
                .ToList();

            // Someone who left and came back with another of their names is there twice, and still driving.
            var placed = found.OrderBy(d => d.Live.IsDnf).DistinctBy(d => d.Item).ToList();

            Place(placed.Where(d => !d.Live.IsDnf).Select(d => d.Item), DriverStateColumn.Driving);
            Place(placed.Where(d => d.Live.IsDnf).Select(d => d.Item), DriverStateColumn.Dnf);
            Place(_driverDropItems.Except(placed.Select(d => d.Item)).OrderBy(d => d.LeaguePosition), DriverStateColumn.NotPresent);

            // Only a race has a fastest lap that counts. Without one, results can't be submitted either.
            _fastestLapDriver = live.StandingsAreFromRace
                ? found.Where(d => d.Live.BestLap != null).OrderBy(d => d.Live.BestLap).FirstOrDefault().Item?.Id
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
            var driver = _drivers.FirstOrDefault(d => d.HasGameName(gameName));

            return driver == null ? null : _driverDropItems.FirstOrDefault(d => d.Id == driver.Id);
        }

        private List<object?> GetListState() =>
            [
                .. _driverDropItems.OrderBy(d => d.Id).Select(d => (object)(d.Id, d.Column, d.Index, d.IsInSession, d.IsOnCamera, d.Car)),
                Live.Current.Session,
                _fastestLapDriver,
                IsFollowingGame,
            ];

        /// <summary>The laps on these tyres and the stops so far, which only mean something during a race.</summary>
        private static string? GetStint(LiveSnapshot live, LiveCar? car)
        {
            if (car == null || live.Session != SessionType.Race) return null;

            var stint = car.StintLaps switch { null => "Stint unknown", 1 => "Stint 1 lap", var laps => $"Stint {laps} laps" };

            return car.Stops switch { 0 => stint, 1 => $"{stint} · 1 stop", var stops => $"{stint} · {stops} stops" };
        }

        private static string GetTyreTitle(LiveCar car)
        {
            var name = car.TyreName == null ? "" : $" (\"{car.TyreName}\" in the game)";

            return car.Tyre == null ? $"Tyres not known{name}, choose them" : $"{car.Tyre} tyres{name}";
        }

        private async Task ChooseTyre(DriverDropItemViewModel driver)
        {
            // The order can change while the dialog is open, so this holds on to the name.
            if (driver.GameName is not { } gameName) return;

            var items = Enum.GetValues<TyreCompound>()
                .Select(t => new SelectionItem<TyreCompound?>(t, t.ToString()) { Mark = TyreMarkOf(t) })
                .Append(new SelectionItem<TyreCompound?>(null, "Unknown") { Mark = TyreMarkOf(null) })
                .ToList();
            var chosen = await SelectionDialog<TyreCompound?>.Show(DialogService, $"Tyres of {driver.Name} until the next stop", items, driver.Car?.Tyre);

            if (chosen != null) Live.SetTyre(gameName, chosen.Value);
        }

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
