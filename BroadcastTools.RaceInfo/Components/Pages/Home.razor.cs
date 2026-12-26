using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.SignalR;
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
        private int? _selectedDriver = null;

        private HubConnection? hubConnection;
        private bool _disposed;
        private List<DriverDropItemViewModel> _driverDropItems = new();
        private MudDropContainer<DriverDropItemViewModel>? _dropContainer;

        [Inject]
        private ISeriesProcessor _seriesProcessor { get; set; }

        [Inject]
        private SettingsStore Settings { get; set; } = default!;

        protected override async Task OnInitializedAsync()
        {
            Live.Updated += OnLiveUpdated;
            _drivers = await _driverProcessor.GetDrivers();
            _series = await _seriesProcessor.GetSeriesAsync();

            var rememberedSerie = _series.FirstOrDefault(s => s.Id == Settings.SelectedSeriesId);

            if (rememberedSerie != null)
            {
                await OnSerieSelected(rememberedSerie.Id, true);
                RefreshDropContainer();
            }

            if (_disposed) return;

            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .WithAutomaticReconnect(new EndlessRetryPolicy())
                .Build();

            await RunUnlessClosed(() => hubConnection.StartAsync());

            // The page is also rendered once before it is live, and the overlays only need this once.
            if (rememberedSerie != null && RendererInfo.IsInteractive) await Preload();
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
                Settings.SelectedSeriesId = selectedId;
                await OnSerieSelected(selectedId, true);
                await Preload();
            }

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task OnSerieSelected(int selectedId, bool forceRefresh = false)
        {
            _selectedSerie = await _seriesProcessor.GetSerieAsync(selectedId);
            _selectedRace = null;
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
            
            var nextRace = _selectedSerie.Races
                .OrderBy(r => r.StartTime)
                .FirstOrDefault(r => r.StartTime >= DateTime.Now.AddHours(-12));

            if (nextRace != null)
            {
                _selectedRace = nextRace;
            }

            FollowGame();
            
            StateHasChanged();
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
                var results = _selectedSerie.Participants.SelectMany(p =>
                    p.Results.Where(r => r.RaceId == selectedId)
                        .Select(r => new { p.DriverId, r.TeamId, r.Position, r.Status, r.FastestLap }))
                    .ToList();
                
                _fastestLapDriver = results.FirstOrDefault(r => r.FastestLap)?.DriverId;
                
                _driverDropItems = _driverDropItems
                    .OrderBy(s => results.FirstOrDefault(d => d.DriverId == s.Id)?.Position)
                    .ThenBy(s => s.LeaguePosition)
                    .ToList();
                
                // Stored results are there to be looked at or corrected, so the game shouldn't replace them.
                if (results.Count > 0) Live.AutomaticOrder = false;

                _driverDropItems.ForEach(d => d.Column = DriverStateColumn.NotPresent);
                
                foreach (var driverResult in results)
                {
                    var element = _driverDropItems.FirstOrDefault(d => d.Id == driverResult.DriverId);
                    
                    if (element == null) continue;

                    await OnDriverTeamSelected(driverResult.DriverId, driverResult.TeamId);
                    element.Column = driverResult.Status;
                    element.Index = driverResult.Status == DriverStateColumn.Dnf ?
                        driverResult.Position - 1 - results.Count(r => r.Status == DriverStateColumn.Driving) :
                        driverResult.Position - 1;
                }

                FollowGame();
                await Preload();
            }

            if (IsFollowingGame)
            {
                RefreshDropContainer();
                return;
            }

            StateHasChanged();
            
            _dropContainer?.Refresh();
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

            if (!await ConfirmSubmit()) return;

            var updateSuccess = await _resultProcessor.ApplyResults(raceResult);
            
            if (!updateSuccess)
            {
                await DialogService.ShowMessageBox("Results not saved", "Make sure at least one driver is placed, and that this race has not been deleted.");
                return;
            }
            
            await OnSerieSelected(_selectedSerie.Id);

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task EditDriver(int? id)
        {
            var parameters = new DialogParameters<SelectionDialog>();

            var driver = _selectedSerie.Participants.FirstOrDefault(x => x.DriverId == id);

            if (driver == null) return;

            parameters.Add(x => x.Items, _selectedSerie.Teams.Select(t => new SelectionDialogViewModel { Key = t.Id, DisplayValue = t.Name }).ToList());

            var dialogReference = await DialogService.ShowAsync<SelectionDialog>("Edit team", parameters);

            var result = await dialogReference.Result;
            
            if (result?.Canceled ?? true) return;

            await OnDriverTeamSelected(id.Value, result.Data as int?);
        }

        private async Task OnDriverTeamSelected(int driverId, int? teamId)
        {
            var selectedDriverVm = _driverDropItems.FirstOrDefault(d => d.Id == driverId);
            
            if (selectedDriverVm == null) return;
            
            if (teamId == null)
            {
                selectedDriverVm.LiveTeam = null;
            }
            else
            {
                var team = _selectedSerie.Teams.FirstOrDefault(x => x.Id == teamId);

                selectedDriverVm.LiveTeam = team;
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
            _selectedDriver = driverId;
            await Send(popUpType);
        }

        private async Task Send(BroadcastPopupItem popUpType)
        {
            await RunUnlessClosed(async () =>
            {
                if (await EnsureConnected()) await hubConnection!.SendAsync("SendMessage", CreateSignal(popUpType));
            });
        }

        /// <summary>Lets the overlays draw everything once, invisibly, so the first fade-in runs smoothly.</summary>
        private async Task Preload()
        {
            var signal = CreateSignal(BroadcastPopupItem.Standings);

            // Nobody has been placed on the grid yet, but their graphics should be drawn too.
            foreach (var driver in signal.Drivers) driver.IsDriving = true;

            await RunUnlessClosed(async () =>
            {
                if (await EnsureConnected()) await hubConnection!.SendAsync("Preload", signal);
            });
        }

        /// <summary>Leaving the page closes the connection, which makes whatever still uses it fail. Nobody is waiting for that anymore.</summary>
        private async Task RunUnlessClosed(Func<Task> action)
        {
            if (_disposed) return;

            try
            {
                await action();
            }
            catch (Exception) when (_disposed)
            {
            }
        }

        private async Task<bool> EnsureConnected()
        {
            // While reconnecting, the connection recovers by itself and can't be started by hand.
            if (hubConnection?.State == HubConnectionState.Disconnected) await hubConnection.StartAsync();

            return IsConnected;
        }

        private RaceInfoSignalModel CreateSignal(BroadcastPopupItem popUpType)
        {
            var result = new RaceInfoSignalModel
            {
                SeriesName = _selectedSerie?.Title,
                PopUpType = popUpType,
                FastestLapDriverId = _fastestLapDriver,
                ActiveDriverId = _selectedDriver,
                Race = _selectedRace,
                Races = _selectedSerie?.Races ?? [],
                Teams = _selectedSerie?.Teams ?? [],
                Results = _selectedSerie?.Participants.Select(p => new DriverResults()
                {
                    DriverId = p.DriverId,
                    Results = p.Results,
                }).ToList() ?? [],
            };

            if (_selectedSerie == null) return result;

            foreach (var entry in _selectedSerie.Participants)
            {
                var selectedDriverVM = _driverDropItems.FirstOrDefault(d => d.Id == entry.DriverId);

                if (selectedDriverVM == null) continue;

                result.Drivers.Add(new SingleDriverViewModel
                {
                    Driver = entry,
                    LiveTeam = selectedDriverVM.LiveTeam,
                    Position = selectedDriverVM.Position + (selectedDriverVM.Column == DriverStateColumn.Dnf ? _driverDropItems.Count(c => c.Column == DriverStateColumn.Driving) : 0),
                    IsDnf = selectedDriverVM.Column == DriverStateColumn.Dnf,
                    IsDriving = selectedDriverVM.Column == DriverStateColumn.Driving,
                    IsReserveDriver = selectedDriverVM.IsReserveDriver,
                });
            }

            return result;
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

            // The container only knows about the new order after this page is drawn.
            StateHasChanged();
            _dropContainer?.Refresh();
        }

        public bool IsConnected =>
            hubConnection?.State == HubConnectionState.Connected;

        public async ValueTask DisposeAsync()
        {
            _disposed = true;
            Live.Updated -= OnLiveUpdated;

            if (hubConnection is not null)
            {
                await hubConnection.DisposeAsync();
            }
        }
    }
}
