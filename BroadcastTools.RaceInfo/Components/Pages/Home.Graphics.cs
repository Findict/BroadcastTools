using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR;
using BroadcastTools.RaceInfo.ViewModels;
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

        private OnAirGraphic? _shownDriver;

        [Inject]
        private DisplayMonitor Monitor { get; set; } = default!;

        private OnAirGraphic? DriverOnAir => Monitor.Find(BroadcastPopupItem.SingleDriver);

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
            if (_shownDriver == DriverOnAir) return;

            _shownDriver = DriverOnAir;
            _dropContainer?.Refresh();
        });

        /// <summary>What pressing the button of a graphic does.</summary>
        private static string GetAction(OnAirGraphic? onAir) =>
            onAir == null ? "Show" :
            onAir.Page < onAir.PageCount ? $"Show page {onAir.Page + 1} of {onAir.PageCount}" :
            "Take off air";

        private string GetDriverAction(DriverDropItemViewModel driver)
        {
            if (DriverOnAir is not { } onAir) return "Show the graphic of this driver";
            if (onAir.DriverId == driver.Id) return "Take off air";

            return $"Take {_driverDropItems.Find(d => d.Id == onAir.DriverId)?.Name ?? "the current driver"} off air first";
        }
    }
}
