using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.SignalR.Client;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class BroadcastDisplay
    {
        private HubConnection? hubConnection;

        [Parameter] public string Style { get; set; }
        
        public BroadcastPageViewModel? ViewModel { get; set; }

        protected override async Task OnInitializedAsync()
        {
            ViewModel = new BroadcastPageViewModel();

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            hubConnection.On<RaceInfoSignalModel>("ReceiveMessage", async (driverInfo) =>
            {
                var animationObject = GetItemFromString(driverInfo.PopUpType);

                if (animationObject == null) return;

                if (animationObject is IAnimationItemViewModel animationItem)
                {
                    if (animationItem.LockWhenActive && animationItem.IsActive) return;

                    if (!animationItem.IsActive)
                    {
                        ViewModel.UpdateValues(driverInfo);

                        if (animationItem is PagedBroadcastAnimationItemViewModel pagedAnimationItem)
                        {
                            pagedAnimationItem.SetPageCount(ViewModel);
                        }
                    }

                    Task.Run(async () => await animationItem.RunAnimation(this));
                }
            });

            await hubConnection.StartAsync();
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
                _ => null,
            };
        }

        public bool IsConnected =>
            hubConnection?.State == HubConnectionState.Connected;

        public async ValueTask DisposeAsync()
        {
            if (hubConnection is not null)
            {
                await hubConnection.DisposeAsync();
            }
        }

        internal async Task UpdateView()
        {
            await InvokeAsync(StateHasChanged);
        }
    }
}
