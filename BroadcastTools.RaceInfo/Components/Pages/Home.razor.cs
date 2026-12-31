using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.Extensions;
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

        /// <summary>The title of the race whose results were just submitted.</summary>
        private string? _savedRace;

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
            Monitor.Changed += OnDisplaysChanged;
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
            var chosen = await SelectionDialog<int>.Show(DialogService, "Choose a series", SelectionItems.ForSeries(_series), _selectedSerie?.Id ?? 0);

            if (chosen == null) return;

            Settings.SelectedSeriesId = chosen.Value;
            await OnSerieSelected(chosen.Value, true);
            await Preload();

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task OnSerieSelected(int selectedId, bool forceRefresh = false)
        {
            _selectedSerie = (await _seriesProcessor.GetSerieAsync(selectedId))!;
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
                _fastestLapDriver = null;
                _savedRace = null;
            }
            else
            {
                _driverDropItems.RemoveAll(d => !newDropItems.Select(n => n.Id).Contains(d.Id));

                // On top of those who are not present, so whoever was just added is easy to find.
                var added = newDropItems.Where(d => _driverDropItems.All(n => n.Id != d.Id)).ToList();
                var notPresent = _driverDropItems.Where(d => d.Column == DriverStateColumn.NotPresent).OrderBy(d => d.Index).ToList();
                _driverDropItems.AddRange(added);
                Place(added.Concat(notPresent), DriverStateColumn.NotPresent);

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
            var chosen = await SelectionDialog<int>.Show(DialogService, "Choose a race", SelectionItems.ForRaces(_selectedSerie), _selectedRace?.Id ?? 0);

            if (chosen == null) return;

            var selectedId = chosen.Value;

            _savedRace = null;
            _selectedRace = _selectedSerie.Races.FirstOrDefault(r => r.Id == selectedId);
            var results = _selectedSerie.Participants.SelectMany(p =>
                p.Results.Where(r => r.RaceId == selectedId)
                    .Select(r => new { p.DriverId, r.TeamId, Position = r.TrackPosition, r.Status, r.FastestLap }))
                .ToList();
            
            _fastestLapDriver = results.FirstOrDefault(r => r.FastestLap)?.DriverId;
            
            // Stored results are there to be looked at or corrected, so the game shouldn't replace them.
            if (results.Count > 0) Live.AutomaticOrder = false;

            var placed = new List<DriverDropItemViewModel>();

            foreach (var driverResult in results.OrderBy(r => r.Position))
            {
                var element = _driverDropItems.FirstOrDefault(d => d.Id == driverResult.DriverId);
                
                if (element == null) continue;

                element.LiveTeam = _selectedSerie.Teams.FirstOrDefault(t => t.Id == driverResult.TeamId);
                element.Column = driverResult.Status;
                placed.Add(element);
            }

            // Everyone gets a place before the lists are drawn, or they end up in the wrong order.
            Place(placed.Where(d => d.Column != DriverStateColumn.Dnf), DriverStateColumn.Driving);
            Place(placed.Where(d => d.Column == DriverStateColumn.Dnf), DriverStateColumn.Dnf);
            Place(_driverDropItems.Except(placed).OrderBy(d => d.LeaguePosition), DriverStateColumn.NotPresent);

            FollowGame();
            RefreshDropContainer();
            await Preload();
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
                await DialogService.Tell("Results not saved", "Make sure at least one driver is placed, and that this race has not been deleted.");
                return;
            }
            
            await OnSerieSelected(_selectedSerie.Id);

            // Not the next race, as these results would be saved to that one if they are submitted again.
            _selectedRace = _selectedSerie.Races.FirstOrDefault(r => r.Id == raceResult.RaceId);
            _savedRace = _selectedRace?.Title;

            await InvokeAsync(StateHasChanged);
            RefreshDropContainer();
        }

        private async Task AddDriver()
        {
            var parameters = new DialogParameters<EditSeriesDriverDialog> { { x => x.StartWithNew, true } };

            if (await EditSeriesDriverDialog.ShowToAdd(DialogService, _selectedSerie, parameters)) await ReloadDrivers();
        }

        private async Task EditDriver(int? id)
        {
            var driver = _driverDropItems.FirstOrDefault(d => d.Id == id);

            if (driver == null) return;

            var chosen = await SelectionDialog<int?>.Show(DialogService, $"Team of {driver.Name} in this race", SelectionItems.ForTeams(_selectedSerie, _driverDropItems, driver.Id), driver.LiveTeam?.Id);

            if (chosen != null) await OnDriverTeamSelected(driver.Id, chosen.Value);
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

        private Task Send(BroadcastPopupItem popUpType) => Send(CreateSignal(popUpType));

        private Task Send(RaceInfoSignalModel signal) => RunUnlessClosed(async () =>
        {
            if (await EnsureConnected()) await hubConnection!.SendAsync("SendMessage", signal);
        });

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
                SeriesLogoUrl = TeamLogos.GetUrl(_selectedSerie),
                PopUpType = popUpType,
                OnlyWhereOnAir = Monitor.Find(popUpType) != null,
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
            Monitor.Changed -= OnDisplaysChanged;

            if (hubConnection is not null)
            {
                await hubConnection.DisposeAsync();
            }
        }
    }
}
