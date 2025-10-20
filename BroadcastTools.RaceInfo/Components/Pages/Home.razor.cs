using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR.Models;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.SignalR.Client;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class Home
    {
        private List<Serie> _series = new();
        private int? _fastestLapDriver;
        private Race? _selectedRace;
        private SerieDetails _selectedSerie;

        private HubConnection? hubConnection;
        private List<DriverDropItemViewModel> _driverDropItems = new();
        private MudDropContainer<DriverDropItemViewModel>? _dropContainer;

        [Inject]
        private ISeriesProcessor _seriesProcessor { get; set; }

        protected override async Task OnInitializedAsync()
        {
            _series = await _seriesProcessor.GetSeriesAsync();

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            await hubConnection.StartAsync();
        }

        private async Task SelectSeries()
        {
            var parameters = new DialogParameters<SelectionDialog>
            {
                {
                    x => x.Items, 
                    _series.Select(s => new SelectionDialogViewModel {Key = s.Id, DisplayValue = s.Title}).ToList()
                }
            };
            
            var dialogReference = await DialogService.ShowAsync<SelectionDialog>("Select series", parameters);

            var result = await dialogReference.Result;

            if (result?.Canceled ?? true) return;

            if (result.Data is int selectedId)
            {
                await OnSerieSelected(selectedId, true);
            }

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task OnSerieSelected(int selectedId, bool forceRefresh = false)
        {
            _selectedSerie = await _seriesProcessor.GetSerieAsync(selectedId);
            var newDropItems = _selectedSerie.Participants.Select((p, i) => new DriverDropItemViewModel
            {
                Id = p.DriverId,
                Name = p.Name,
                DriverNumber = p.DriverNumber,
                FlagCode = p.FlagCode,
                LeaguePosition = p.Position,
                LeaguePoints = p.Points,
                LiveTeam = p.Team,
                TeamColor = p.Team?.Color ?? "black",
                IsReserveDriver = p.Team?.Id == null,
                Index = i
            }).ToList();
            
            if (forceRefresh)
            {
                _driverDropItems = newDropItems;
            }
            else
            {
                _driverDropItems.RemoveAll(d => !newDropItems.Select(n => n.Id).Contains(d.Id));
                _driverDropItems.AddRange(newDropItems.Where(d => !_driverDropItems.Select(n => n.Id).Contains(d.Id)).ToList());

                foreach (var driverDropItem in _driverDropItems)
                {
                    var matchingItem = newDropItems.SingleOrDefault(s => s.Id == driverDropItem.Id);
                    
                    if (matchingItem == null) continue;

                    driverDropItem.LeaguePosition = matchingItem.LeaguePosition;
                    driverDropItem.LeaguePoints = matchingItem.LeaguePoints;
                }
            }
        }

        private async Task SelectRace()
        {
            var parameters = new DialogParameters<SelectionDialog>
            {
                {
                    x => x.Items, 
                    _selectedSerie.Races.Select(r => new SelectionDialogViewModel { Key = r.Id, DisplayValue = r.Title }).ToList()
                }
            };

            var dialogReference = await DialogService.ShowAsync<SelectionDialog>("Select race", parameters);

            var result = await dialogReference.Result;

            if (result?.Canceled ?? true) return;

            if (result.Data is int selectedId)
            {
                _selectedRace = _selectedSerie.Races.FirstOrDefault(r => r.Id == selectedId);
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
            var finishedDrivers = _driverDropItems.Count(d => d.Column == DriverStateColumn.Driving);

            foreach (var driver in _selectedSerie.Participants)
            {
                var driverVM = _driverDropItems.FirstOrDefault(d => d.Id == driver.DriverId);

                if (driverVM == null || driverVM.Column == null || driverVM.Column == DriverStateColumn.NotPresent) continue;

                var newDriverResult = new DriverRaceResult
                {
                    DriverId = driver.DriverId,
                    TeamId = driverVM.LiveTeam?.Id,
                    Position = driverVM.Position + (driverVM.Column == DriverStateColumn.Dnf ? finishedDrivers : 0),
                    Status = driverVM.Column
                };

                driverResults.Add(newDriverResult);
            }

            raceResult.DriverResults = driverResults;

            var updateSuccess = await _resultProcessor.ApplyResults(raceResult);
            
            if (!updateSuccess) return;
            
            await OnSerieSelected(_selectedSerie.Id);

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task EditDriver(int? id)
        {
            var parameters = new DialogParameters<SelectionDialog>();

            var driver = _selectedSerie.Participants.FirstOrDefault(x => x.DriverId == id);
            var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == id);

            if (driver == null) return;

            parameters.Add(x => x.Items, _selectedSerie.Teams.Select(t => new SelectionDialogViewModel { Key = t.Id, DisplayValue = t.Name }).ToList());

            var dialogReference = await DialogService.ShowAsync<SelectionDialog>("Edit team", parameters);

            var result = await dialogReference.Result;
            
            if (result?.Canceled ?? true) return;

            if (result.Data is int selectedId)
            {
                var team = _selectedSerie.Teams.FirstOrDefault(x => x.Id == selectedId);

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
            if (hubConnection is not null)
            {
                if (!IsConnected)
                {
                    await hubConnection.StartAsync();

                    if (!IsConnected)
                    {
                        return;
                    }
                }
                
                var result = new RaceInfoSignalModel
                {
                    SeriesName = _selectedSerie?.Title,
                    PopUpType = popUpType,
                    FastestLapDriverId = _fastestLapDriver,
                    ActiveDriverId = driverId,
                    Race = _selectedRace,
                    Races = _selectedSerie?.Races ?? [],
                    Teams = _selectedSerie?.Teams ?? [],
                    Results = _selectedSerie?.Participants.Select(p => new DriverResults()
                    {
                        DriverId = p.DriverId,
                        Results = p.Results,
                    }).ToList() ?? [],
                };

                if (_selectedSerie != null)
                {
                    foreach (var entry in _selectedSerie.Participants.ToList()) 
                    {
                        var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == entry.DriverId);

                        if (selectedDriverVM == null) continue;

                        result.Drivers.Add(new SingleDriverViewModel
                        {
                            Driver = entry,
                            LiveTeam = selectedDriverVM?.LiveTeam,
                            Position = selectedDriverVM?.Position + (selectedDriverVM.Column == DriverStateColumn.Dnf ? _driverDropItems.Count(c => c.Column == DriverStateColumn.Driving) : 0),
                            IsDnf = selectedDriverVM?.Column == DriverStateColumn.Dnf,
                            IsDriving = selectedDriverVM?.Column == DriverStateColumn.Driving,
                            IsReserveDriver = selectedDriverVM.IsReserveDriver,
                        });
                    }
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
