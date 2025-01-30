using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.SignalR.Client;

namespace BroadcastTools.RaceInfo.Components.Pages
{

    public partial class BroadcastDisplay
    {
        private Dictionary<string, object?> fieldValues = new();
        private HubConnection? hubConnection;
        private bool showAnimation = false;

        public BroadcastPageViewModel? ViewModel { get; set; }

        protected override async Task OnInitializedAsync()
        {
            ViewModel = new BroadcastPageViewModel();

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            hubConnection.On<RaceInfoSignalModel>("ReceiveMessage", async (driverInfo) =>
            {
                var animationItem = GetItemFromString(driverInfo.PopUpType);

                if (!animationItem.IsActive)
                {
                    if (animationItem == null || animationItem.IsActive) return;

                    ViewModel.UpdateValues(driverInfo);

                    Task.Run(async () => await animationItem.RunAnimation(this));
                }
            });

            await hubConnection.StartAsync();
        }

        private BroadcastAnimationItemViewModel? GetItemFromString(string popUpType)
        {
            return ViewModel?.SingleDriverElement;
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
