using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    /// <summary>The part of the control page about the graphics, and what is on air.</summary>
    public partial class Home
    {
        private record Graphic(BroadcastPopupItem Item, string Name, string Icon);

        private record GraphicGroup(string Name, int Columns, Graphic[] Graphics);

        private static readonly GraphicGroup[] _graphics =
        [
            new("Before the race", 2,
            [
                new(BroadcastPopupItem.PressConference, "Press conference", Icons.Material.Filled.Mic),
                new(BroadcastPopupItem.Calendar, "Calendar", Icons.Material.Filled.CalendarMonth),
                new(BroadcastPopupItem.RaceTeams, "Race teams", Icons.Material.Filled.People),
                new(BroadcastPopupItem.StartingGrid, "Starting grid", Icons.Material.Filled.Grid3x3),
            ]),
            new("During", 1,
            [
                new(BroadcastPopupItem.SafetyCar, "Safety car", Icons.Material.Filled.CarCrash),
            ]),
            new("After the race", 1,
            [
                new(BroadcastPopupItem.RaceWinner, "Race winner", Icons.Material.Filled.MilitaryTech),
                new(BroadcastPopupItem.Results, "Race results", Icons.Material.Filled.Flag),
            ]),
            new("Championship", 3,
            [
                new(BroadcastPopupItem.Standings, "Driver standings", Icons.Material.Filled.Leaderboard),
                new(BroadcastPopupItem.TeamStandings, "Team standings", Icons.Material.Filled.Leaderboard),
                new(BroadcastPopupItem.DriverScoringTable, "Scoring table", Icons.Material.Filled.TableChart),
                new(BroadcastPopupItem.ChampionshipSummary, "Championship summary", Icons.Material.Filled.Summarize),
                new(BroadcastPopupItem.ChampionshipWinner, "Declare champion", Icons.Material.Filled.EmojiEvents),
            ]),
        ];

        private (OnAirGraphic?, OnAirGraphic?) _shownDrivers;
        private bool _isPreparingCard;

        [Inject]
        private DisplayMonitor Monitor { get; set; } = default!;

        [Inject]
        private IServiceScopeFactory Scopes { get; set; } = default!;

        private OnAirGraphic? DriverOnAir => Monitor.Find(BroadcastPopupItem.SingleDriver);

        private OnAirGraphic? CardOnAir => Monitor.Find(BroadcastPopupItem.DriverCard);

        private string DisplaySummary
        {
            get
            {
                var styles = Monitor.Displays
                    .Select(d => BroadcastStyles.All.First(s => s.Key == d.Style).Name)
                    .Order()
                    .ToList();

                return styles.Count switch
                {
                    0 => "No display is open, so nobody sees these graphics. Open one from the menu.",
                    1 => $"1 display open: {styles[0]}",
                    _ => $"{styles.Count} displays open: {string.Join(", ", styles)}",
                };
            }
        }

        private void OnDisplaysChanged() => _ = InvokeAsync(() =>
        {
            if (_disposed) return;

            StateHasChanged();

            // The lists only draw their drivers again when asked to.
            if (_shownDrivers == (DriverOnAir, CardOnAir)) return;

            _shownDrivers = (DriverOnAir, CardOnAir);
            _dropContainer?.Refresh();
        });

        /// <summary>What pressing the button of a graphic does.</summary>
        private static string GetAction(OnAirGraphic? onAir) =>
            onAir == null ? "Show" :
            onAir.Page < onAir.PageCount ? $"Show page {onAir.Page + 1} of {onAir.PageCount}" :
            "Take off air";

        /// <summary>Shows the info card of a driver, or takes the card that is on air off.</summary>
        private async Task SendCard(int driverId)
        {
            // A second click while the first is still busy would take the card off again.
            if (_isPreparingCard) return;

            _isPreparingCard = true;

            try
            {
                var signal = CreateSignal(BroadcastPopupItem.DriverCard);

                if (!signal.OnlyWhereOnAir)
                {
                    signal.DriverCard = await CreateCard(driverId);

                    if (signal.DriverCard == null) return;
                }

                await Send(signal);
            }
            finally
            {
                _isPreparingCard = false;
            }
        }

        private async Task<DriverCardViewModel?> CreateCard(int driverId)
        {
            var team = _driverDropItems.Find(d => d.Id == driverId)?.LiveTeam;

            // With a connection of its own, as this page can be busy with the other one when the game changes something.
            await using var scope = Scopes.CreateAsyncScope();
            var services = scope.ServiceProvider;
            var career = await DriverCareer.Load(driverId, services.GetRequiredService<IDriverProcessor>(), services.GetRequiredService<IResultProcessor>(), services.GetRequiredService<ISeriesProcessor>());

            return career == null ? null : DriverCardViewModel.Create(career, _selectedSerie, _selectedRace, team);
        }

        /// <param name="onAir">What is on air of this kind of graphic, for any driver.</param>
        private string GetDriverAction(DriverDropItemViewModel driver, OnAirGraphic? onAir, string name)
        {
            if (onAir == null) return $"Show the {name} of this driver";
            if (onAir.DriverId == driver.Id) return "Take off air";

            return $"Take {_driverDropItems.Find(d => d.Id == onAir.DriverId)?.Name ?? "the current driver"} off air first";
        }
    }
}
