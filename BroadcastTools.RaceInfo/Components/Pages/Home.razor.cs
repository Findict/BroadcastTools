using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.SignalR.Client;
using MudBlazor;
using static MudBlazor.CategoryTypes;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class Home
    {
        private List<Driver> _drivers = new();

        private HubConnection? hubConnection;
        private List<DriverDropItemViewModel> _driverDropItems = new();
        private MudDropContainer<DriverDropItemViewModel> _dropContainer;

        protected override async Task OnInitializedAsync()
        {
            _drivers = await _driverProcessor.GetDrivers();

            for (int i = 0; i < _drivers.Count; i++)
            {
                var item = _drivers[i];

                _driverDropItems.Add(new DriverDropItemViewModel
                {
                    Id = item.Id,
                    Name = item.Name,
                    FlagCode = item.FlagCode,
                    TeamColor = item.Team?.Color
                });
            }

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            await hubConnection.StartAsync();
        }

        private async Task Send(int id)
        {
            if (hubConnection is not null && IsConnected)
            {
                var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == id);

                if (selectedDriverVM == null) return;

                var selectedDriver = _drivers.FirstOrDefault(d => d.Id == selectedDriverVM.Id);

                if (selectedDriver == null) return;

                var driverInfo = new DriverInfo
                {
                    Name = selectedDriver.Name?.ToUpper(),
                    Number = selectedDriver.DriverNumber,
                    Flag = selectedDriver.FlagCode?.ToLower(),
                    TeamName = selectedDriver.Team?.Name?.ToUpper(),
                    Position = selectedDriverVM.Position
                };

                await hubConnection.SendAsync("SendMessage", driverInfo);
            }
        }

        private void TaskUpdated(MudItemDropInfo<DriverDropItemViewModel> info)
        {
            UpdateItemIndices(info.Item, info.DropzoneIdentifier == "Driving"? info.IndexInZone : null);

            info.Item.Column = info.DropzoneIdentifier;
        }

        private void UpdateItemIndices(DriverDropItemViewModel itemMoved, int? newIndex)
        {
            int? oldIndex = itemMoved.Column == "Driving" ? itemMoved.Index : null;

            if (oldIndex == newIndex) return;

            var shift = newIndex == null || (oldIndex != null && newIndex > oldIndex) ? -1 : 1;

            var itemsToChange = _dropContainer.Items
                .Where(i => i != itemMoved && 
                            i.Column == "Driving" &&
                            (newIndex == null && i.Index > oldIndex ||
                             oldIndex == null && i.Index >= newIndex ||
                             oldIndex != null && newIndex != null && (i.Index - newIndex) * (i.Index - oldIndex) <= 0));

            foreach (var item in itemsToChange)
            {
                item.Index += shift;
            }

            itemMoved.Index = newIndex;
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
    }
}
