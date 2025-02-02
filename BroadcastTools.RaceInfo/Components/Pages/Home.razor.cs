using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.SignalR.Client;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class Home
    {
        private List<Driver> _drivers = new();
        private List<Team> _teams = new();
        private List<Race> _races = new();
        private int? _fastestLapDriver;
        private Race? _selectedRace;

        private HubConnection? hubConnection;
        private List<DriverDropItemViewModel> _driverDropItems = new();
        private MudDropContainer<DriverDropItemViewModel>? _dropContainer;

        protected override async Task OnInitializedAsync()
        {
            _drivers = await _driverProcessor.GetDrivers();
            _teams = await _teamProcessor.GetTeams();
            _races = await _raceProcessor.GetRaces();

            for (int i = 0; i < _drivers.Count; i++)
            {
                var item = _drivers[i];

                _driverDropItems.Add(new DriverDropItemViewModel
                {
                    Id = item.Id,
                    Name = item.Name,
                    DriverNumber = item.DriverNumber,
                    FlagCode = item.FlagCode,
                    LeaguePosition = item.Position,
                    LeaguePoints = item.Points,
                    LiveTeam = item.Team,
                    TeamColor = item.Team?.Color ?? "#FFFFFF",
                    IsReserveDriver = item.Team?.Id == null,
                    Index = i
                });
            }

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            await hubConnection.StartAsync();
        }

        private async Task SelectRace()
        {
            var parameters = new DialogParameters<SelectRaceDialog>
            {
                { x => x.Races, _races }
            };

            var dialogReference = await DialogService.ShowAsync<SelectRaceDialog>("Select race", parameters);

            var result = await dialogReference.Result;

            if (result?.Canceled ?? true) return;

            if (result.Data is int selectedId)
            {
                _selectedRace = _races.FirstOrDefault(r => r.Id == selectedId);
            }

            StateHasChanged();
        }

        private async Task SubmitResults()
        {
            if (_selectedRace?.Id == null || _fastestLapDriver == null) return;

            var raceResult = new RaceResults()
            {
                RaceId = _selectedRace.Id,
                FastestLapDriverId = _fastestLapDriver.Value
            };

            var driverResults = new List<DriverRaceResult>();

            foreach (var driver in _drivers)
            {
                var driverVM = _driverDropItems.FirstOrDefault(d => d.Id == driver.Id);

                if (driverVM == null || driverVM.Column == null || driverVM.Column == DriverStateColumn.NotPresent) continue;

                var newDriverResult = new DriverRaceResult
                {
                    DriverId = driver.Id,
                    TeamId = driverVM.LiveTeam?.Id,
                    Position = driverVM.Column == DriverStateColumn.Dnf ? -1 : driverVM.Position,
                    Status = driverVM.Column
                };

                driverResults.Add(newDriverResult);
            }

            raceResult.DriverResults = driverResults;

            _drivers = await _resultProcessor.ApplyResults(raceResult);

            foreach (var driverVM in _driverDropItems)
            {
                var relatedDriver = _drivers.FirstOrDefault(d => d.Id == driverVM.Id);

                if (relatedDriver == null) continue;

                driverVM.LeaguePosition = relatedDriver.Position;
                driverVM.LeaguePoints = relatedDriver.Points;
            }

            _teams = await _teamProcessor.GetTeams();

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task EditDriver(int? id)
        {
            var parameters = new DialogParameters<SelectTeamDialog>();

            var driver = _drivers.FirstOrDefault(x => x.Id == id);
            var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == id);

            if (driver == null) return;

            parameters.Add(x => x.Teams, _teams);

            var dialogReference = await DialogService.ShowAsync<SelectTeamDialog>("Edit team", parameters);

            var result = await dialogReference.Result;
            
            if (result?.Canceled ?? true) return;

            if (result.Data is int selectedId)
            {
                var team = _teams.FirstOrDefault(x => x.Id == selectedId);

                if (selectedDriverVM == null) return;

                selectedDriverVM.LiveTeam = team;
            }
            else if (result.Data == null)
            {
                selectedDriverVM.LiveTeam = null;

                if (selectedDriverVM == null) return;
            }

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task SetFLDriver(int id)
        {
            _fastestLapDriver = id;

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task Send(BroadcastPopupItem popUpType, int? driverId = null)
        {
            if (hubConnection is not null && IsConnected)
            {
                var result = new RaceInfoSignalModel
                {
                    PopUpType = popUpType,
                    FastestLapDriverId = _fastestLapDriver,
                    ActiveDriverId = driverId,
                    Race = _selectedRace,
                    Teams = _teams
                };

                foreach (var driver in _drivers.ToList()) 
                {
                    var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == driver.Id);

                    if (selectedDriverVM == null) continue;

                    result.Drivers.Add(new SingleDriverViewModel
                    {
                        Driver = driver,
                        LiveTeam = selectedDriverVM?.LiveTeam,
                        Position = selectedDriverVM?.Position + (selectedDriverVM.Column == DriverStateColumn.Dnf ? _driverDropItems.Count(c => c.Column == DriverStateColumn.Driving) : 0),
                        IsDnf = selectedDriverVM?.Column == DriverStateColumn.Dnf,
                        IsDriving = selectedDriverVM?.Column == DriverStateColumn.Driving,
                        IsReserveDriver = selectedDriverVM.IsReserveDriver
                    });
                }

                await hubConnection.SendAsync("SendMessage", result);
            }
        }

        private void ItemMoved(MudItemDropInfo<DriverDropItemViewModel> info)
        {
            UpdateItemIndices(info.Item, info.IndexInZone, info.DropzoneIdentifier);
        }

        private void UpdateItemIndices(DriverDropItemViewModel itemMoved, int newIndex, string newDropZone)
        {
            var movedItem = _driverDropItems.FirstOrDefault(d => d.Id == itemMoved.Id);

            if (movedItem == null) return;

            int oldIndex = movedItem.Index;
            string oldDropZone = movedItem.Column;

            foreach (var item in _driverDropItems.Where(d => d.Column == oldDropZone && d.Index > oldIndex).ToList())
            {
                item.Index--;
            }

            foreach (var item in _driverDropItems.Where(d => d.Column == newDropZone && d.Index >= newIndex).ToList())
            {
                item.Index++;
            }

            movedItem.Index = newIndex;
            movedItem.Column = newDropZone;
        }

        private void RefreshDropContainer()
        {
            _driverDropItems = _driverDropItems.OrderBy(d => d.Index).ToList();

            _dropContainer?.Refresh();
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
