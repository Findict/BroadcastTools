using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.SignalR.Client;
using MudBlazor;
using static MudBlazor.Colors;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class Home
    {
        private List<Driver> _drivers = new();
        private List<Team> _teams = new();

        private HubConnection? hubConnection;
        private List<DriverDropItemViewModel> _driverDropItems = new();
        private MudDropContainer<DriverDropItemViewModel>? _dropContainer;

        protected override async Task OnInitializedAsync()
        {
            _drivers = await _driverProcessor.GetDrivers();
            _teams = await _teamProcessor.GetTeams();

            for (int i = 0; i < _drivers.Count; i++)
            {
                var item = _drivers[i];

                _driverDropItems.Add(new DriverDropItemViewModel
                {
                    Id = item.Id,
                    Name = item.Name,
                    FlagCode = item.FlagCode,
                    LeaguePosition = item.Position,
                    InitialTeamColor = item.Team?.Color ?? "#FFFFFF",
                    TeamColor = item.Team?.Color ?? "#FFFFFF",
                    IsReserveDriver = item.Team?.Id == null
                });
            }

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            await hubConnection.StartAsync();
        }

        private async Task EditDriver(int? id)
        {
            var parameters = new DialogParameters<EditDriverDialog>();

            var driver = _drivers.FirstOrDefault(x => x.Id == id);
            var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == id);

            if (driver == null) return;

            parameters.Add(x => x.Teams, _teams);

            var dialogReference = await DialogService.ShowAsync<EditDriverDialog>("Edit team", parameters);

            var result = await dialogReference.Result;
            
            if (result.Canceled) return;

            if (result.Data is int selectedId)
            {
                var team = _teams.FirstOrDefault(x => x.Id == selectedId);

                if (team == null) return;

                driver.Team = team;

                if (selectedDriverVM == null) return;

                selectedDriverVM.TeamColor = team.Color ?? "#FFFFFF";
            }
            else if (result.Data == null)
            {
                driver.Team = null;

                if (selectedDriverVM == null) return;

                selectedDriverVM.TeamColor = "#FFFFFF";
            }

            StateHasChanged();
            await Task.Delay(1);
        }

        private async Task Send(int? id)
        {
            if (hubConnection is not null && IsConnected)
            {
                var result = new RaceInfoSignalModel
                {
                    PopUpType = id == null ? "Standings" : "SingleDriver"
                };

                foreach (var driver in _drivers.ToList()) 
                {
                    var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == id);

                    result.Drivers.Add(new SingleDriverViewModel
                    {
                        Driver = driver,
                        Position = selectedDriverVM?.Position,
                        IsDnf = selectedDriverVM != null && selectedDriverVM.Column == DriverStateColumn.Dnf,
                        IsDriving = selectedDriverVM != null && selectedDriverVM.Column == DriverStateColumn.Driving,
                        IsReserveDriver = selectedDriverVM != null && selectedDriverVM.IsReserveDriver
                    });
                }

                if (id != null)
                {
                    var selectedDriver = _drivers.FirstOrDefault(d => d.Id == id);
                    var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == id);

                    if (selectedDriver != null && selectedDriver.Team == null)
                    {
                        selectedDriver.Team = new Team
                        {
                            Name = "Reserve Driver"
                        };
                    }

                    result.ActiveDriverId = id;
                }

                await hubConnection.SendAsync("SendMessage", result);
            }
        }

        private void TaskUpdated(MudItemDropInfo<DriverDropItemViewModel> info)
        {
            UpdateItemIndices(info.Item, info.DropzoneIdentifier == DriverStateColumn.Driving ? info.IndexInZone : null);

            info.Item.Column = info.DropzoneIdentifier;
        }

        private void UpdateItemIndices(DriverDropItemViewModel itemMoved, int? newIndex)
        {
            int? oldIndex = itemMoved.Column == DriverStateColumn.Driving ? itemMoved.Index : null;

            if (oldIndex == newIndex) return;

            var shift = newIndex == null || (oldIndex != null && newIndex > oldIndex) ? -1 : 1;

            var itemsToChange = _dropContainer?.Items
                .Where(i => i != itemMoved && 
                            i.Column == DriverStateColumn.Driving &&
                            (newIndex == null && i.Index > oldIndex ||
                             oldIndex == null && i.Index >= newIndex ||
                             oldIndex != null && newIndex != null && (i.Index - newIndex) * (i.Index - oldIndex) <= 0));

            if (itemsToChange == null) return;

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
