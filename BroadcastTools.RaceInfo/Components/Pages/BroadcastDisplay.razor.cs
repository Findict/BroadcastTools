using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.SignalR.Client;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class BroadcastDisplay
    {
        private static readonly TimeSpan _warmUpDuration = TimeSpan.FromSeconds(3);

        private HubConnection? hubConnection;
        private BroadcastPageViewModel? _warmUpViewModel;

        /// <summary>Null when there is no such style.</summary>
        [Parameter] public string? Style { get; set; }
        
        public BroadcastPageViewModel? ViewModel { get; set; }

        [Inject] private DisplayMonitor Monitor { get; set; } = default!;

        [Inject] private BrowserConnection Browser { get; set; } = default!;

        private bool _disposed;

        protected override void OnParametersSet()
        {
            Style = BroadcastStyles.All.Select(s => s.Key).FirstOrDefault(k => k.Equals(Style, StringComparison.OrdinalIgnoreCase));
            ReportOnAir();
        }

        protected override async Task OnInitializedAsync()
        {
            ViewModel = new BroadcastPageViewModel();
            Browser.Changed += ReportOnAir;

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .WithAutomaticReconnect(new EndlessRetryPolicy())
                .Build();

            hubConnection.On<RaceInfoSignalModel>("ReceiveMessage", async (driverInfo) =>
            {
                var animationObject = GetItemFromString(driverInfo.PopUpType);

                if (animationObject == null) return;

                if (animationObject is IAnimationItemViewModel animationItem)
                {
                    if (animationItem.LockWhenActive && animationItem.IsActive) return;
                    if (driverInfo.OnlyWhereOnAir && !animationItem.IsActive) return;

                    if (!animationItem.IsActive)
                    {
                        ViewModel.UpdateValues(driverInfo);

                        if (animationItem is PagedBroadcastAnimationItemViewModel pagedAnimationItem)
                        {
                            pagedAnimationItem.SetPageCount(ViewModel);
                        }

                        if (animationItem is ChampionshipSummaryAnimationItemViewModel summaryItem)
                        {
                            summaryItem.Summary = ChampionshipSummaryViewModel.Create(ViewModel);
                        }
                    }

                    Task.Run(async () => await animationItem.RunAnimation(this));
                }
            });

            // Not awaited: messages are handled one by one, so waiting here would hold up the next graphic.
            hubConnection.On<RaceInfoSignalModel>("ReceivePreload", driverInfo => { _ = WarmUp(driverInfo); });

            await hubConnection.StartAsync();
        }

        protected override async Task OnAfterRenderAsync(bool firstRender)
        {
            if (!firstRender) return;

            var latest = hubConnection == null ? null : await GetLatestPreload(hubConnection);

            if (latest != null) await WarmUp(latest);
        }

        private static async Task<RaceInfoSignalModel?> GetLatestPreload(HubConnection connection)
        {
            // The first render can happen while the connection is still starting.
            while (connection.State == HubConnectionState.Connecting) await Task.Delay(50);

            return connection.State == HubConnectionState.Connected
                ? await connection.InvokeAsync<RaceInfoSignalModel?>("GetPreload")
                : null;
        }

        private async Task WarmUp(RaceInfoSignalModel driverInfo)
        {
            // Drawing everything takes a moment, so never do it while viewers are looking at a graphic.
            if (ViewModel?.IsOnAir ?? true) return;

            var warmUp = BroadcastPageViewModel.CreateWarmUp(driverInfo);
            _warmUpViewModel = warmUp;
            await UpdateView();

            await Task.Delay(_warmUpDuration);

            // A newer warm-up may have taken over in the meantime.
            if (_warmUpViewModel != warmUp) return;

            _warmUpViewModel = null;
            await UpdateView();
        }

        private IAnimationItemViewModel? GetItemFromString(BroadcastPopupItem popUpItem)
        {
            return popUpItem switch
            {
                BroadcastPopupItem.SingleDriver => ViewModel?.SingleDriverElement,
                BroadcastPopupItem.Standings => ViewModel?.StandingsElement,
                BroadcastPopupItem.Results => ViewModel?.RaceResultsElement,
                BroadcastPopupItem.StartingGrid => ViewModel?.StartingGridElement,
                BroadcastPopupItem.RaceTeams => ViewModel?.TeamDriversElement,
                BroadcastPopupItem.TeamStandings => ViewModel?.TeamsStandingsElement,
                BroadcastPopupItem.DriverScoringTable => ViewModel?.DriverScoringTableElement,
                BroadcastPopupItem.RaceWinner => ViewModel?.RaceWinnerElement,
                BroadcastPopupItem.ChampionshipWinner => ViewModel?.ChampionshipWinnerElement,
                BroadcastPopupItem.SafetyCar => ViewModel?.SafetyCarElement,
                BroadcastPopupItem.Calendar => ViewModel?.CalendarElement,
                BroadcastPopupItem.PressConference => ViewModel?.PressConferenceElement,
                BroadcastPopupItem.ChampionshipSummary => ViewModel?.ChampionshipSummaryElement,
                BroadcastPopupItem.DriverCard => ViewModel?.DriverCardElement,
                _ => null,
            };
        }

        public bool IsConnected =>
            hubConnection?.State == HubConnectionState.Connected;

        /// <summary>Lets the control page know what this display shows.</summary>
        private void ReportOnAir()
        {
            // The page is also rendered once before it is live, which is not a display.
            if (!RendererInfo.IsInteractive) return;

            if (_disposed || Browser.IsDown || Style == null)
            {
                Monitor.Remove(this);
                return;
            }

            Monitor.Report(this, new DisplayState(Style, [.. Enum.GetValues<BroadcastPopupItem>().Select(GetOnAirGraphic).OfType<OnAirGraphic>()]));

            // It may have been closed in the meantime, by another thread.
            if (_disposed) Monitor.Remove(this);
        }

        private OnAirGraphic? GetOnAirGraphic(BroadcastPopupItem item) => GetItemFromString(item) switch
        {
            not { IsActive: true } => null,
            PagedBroadcastAnimationItemViewModel paged => new OnAirGraphic(item, paged.ActivePageIndex + 1, paged.PageCount),
            _ => new OnAirGraphic(item, DriverId: item switch
            {
                BroadcastPopupItem.SingleDriver => ViewModel?.ActiveDriver?.Driver?.DriverId,
                BroadcastPopupItem.DriverCard => ViewModel?.DriverCard?.DriverId,
                _ => null,
            }),
        };

        public async ValueTask DisposeAsync()
        {
            _disposed = true;
            Browser.Changed -= ReportOnAir;
            Monitor.Remove(this);
            ViewModel?.ChampionshipSummaryElement.Stop();

            if (hubConnection is not null)
            {
                await hubConnection.DisposeAsync();
            }
        }

        internal async Task UpdateView()
        {
            await InvokeAsync(StateHasChanged);
            ReportOnAir();
        }
    }
}
