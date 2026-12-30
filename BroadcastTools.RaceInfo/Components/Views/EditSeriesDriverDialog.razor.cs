using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class EditSeriesDriverDialog
    {
        [CascadingParameter]
        private IMudDialogInstance? MudDialog { get; set; }

        [Parameter] public int SeriesId { get; set; }
        [Parameter] public int? DriverId { get; set; }
        /// <summary>The driver to suggest when adding one.</summary>
        [Parameter] public int? SuggestedDriverId { get; set; }

        /// <summary>The team to suggest when adding a driver.</summary>
        [Parameter] public int? SuggestedTeamId { get; set; }

        /// <summary>Starts with the fields for a new driver, instead of the list of existing ones.</summary>
        [Parameter] public bool StartWithNew { get; set; }

        [Parameter] public string? SuggestedName { get; set; }

        /// <summary>The name in the game to link to whoever is added.</summary>
        [Parameter] public string? SuggestedGameName { get; set; }

        [Inject] private IDriverProcessor _driverProcessor { get; set; }

        [Inject] private ISeriesProcessor _seriesProcessor { get; set; }

        [Inject] private IResultProcessor ResultProcessor { get; set; } = default!;

        private List<Driver> _availableDrivers = [];
        private List<SerieDriver> _otherDrivers = [];
        private List<Team> _teams = [];
        private List<Driver> _drivers = [];
        private Driver? _driver;
        private bool _isNew;
        private string? _name;
        private ElementReference _nameInput;
        private bool _hasFocused;
        private string? _flagCode;
        private string? _gameName;
        private int? _number;
        private int? _teamId;

        private bool CanSubmit => _isNew ? !string.IsNullOrWhiteSpace(_name) : _driver != null;

        /// <summary>Most likely the same person, who would otherwise end up with their results split over two drivers.</summary>
        private Driver? SameName => string.IsNullOrWhiteSpace(_name) ? null : _drivers.Find(d => string.Equals(d.Name?.Trim(), _name.Trim(), StringComparison.OrdinalIgnoreCase));

        private string? NumberTakenBy => _number == null ? null : _otherDrivers.FirstOrDefault(d => d.DriverNumber == _number)?.Name;

        /// <summary>Asks who to add to a series.</summary>
        /// <returns>Whether someone was added.</returns>
        public static async Task<bool> ShowToAdd(IDialogService dialogService, SerieDetails serie, DialogParameters<EditSeriesDriverDialog> parameters)
        {
            parameters.Add(x => x.SeriesId, serie.Id);

            var dialog = await dialogService.ShowAsync<EditSeriesDriverDialog>($"Add driver to {serie.Title}", parameters);

            return await dialog.Result is { Canceled: false };
        }

        protected override async Task OnInitializedAsync()
        {
            var serie = (await _seriesProcessor.GetSerieAsync(SeriesId))!;
            _drivers = await _driverProcessor.GetDrivers();
            _isNew = DriverId == null && StartWithNew;
            _name = SuggestedName;
            _gameName = SuggestedGameName;

            _teams = serie.Teams.OrderBy(t => t.Name).ToList();
            _otherDrivers = serie.Participants.Where(p => p.DriverId != DriverId).ToList();
            _availableDrivers = _drivers.Where(d => _otherDrivers.All(p => p.DriverId != d.Id)).OrderBy(d => d.Name).ToList();
            _driver = _availableDrivers.FirstOrDefault(d => d.Id == (DriverId ?? SuggestedDriverId));
            _teamId = SuggestedTeamId;

            if (serie.Participants.FirstOrDefault(p => p.DriverId == DriverId) is { } participant)
            {
                _number = participant.DriverNumber;
                _teamId = participant.Team?.Id;
            }
        }

        protected override async Task OnAfterRenderAsync(bool firstRender)
        {
            // The field is only there once the drivers are loaded.
            if (_hasFocused || !_isNew || _nameInput.Context == null) return;

            _hasFocused = true;
            await _nameInput.FocusAsync();
        }

        private string GetDrivers(int teamId)
        {
            var names = _otherDrivers.Where(d => d.Team?.Id == teamId).Select(d => d.Name).ToList();

            return names.Count == 0 ? "No other drivers" : string.Join(", ", names);
        }

        private async Task ChooseDriver()
        {
            var items = _availableDrivers.Select(d => new SelectionItem<Driver?>(d, d.Name ?? "") { FlagCode = d.FlagCode, Keywords = string.Join(" ", d.GameNames) }).ToList();
            var chosen = await SelectionDialog<Driver?>.Show(DialogService, "Choose a driver", items, _driver, hasCurrent: _driver != null);

            if (chosen != null) _driver = chosen.Value;
        }

        private void UseExisting(Driver driver)
        {
            _driver = driver;
            _isNew = false;
        }

        private async Task Submit()
        {
            if (_isNew)
            {
                await _driverProcessor.AddDriver(new CreateDriverModel
                {
                    Name = _name?.Trim(),
                    FlagCode = _flagCode,
                    GameNames = _gameName == null ? [] : [_gameName],
                    SeriesId = SeriesId,
                    TeamId = _teamId,
                    DriverNumber = _number
                });

                MudDialog?.Close();
                return;
            }

            if (_driver == null) return;

            if (DriverId == null)
            {
                if (SuggestedGameName != null) await _driverProcessor.LinkGameName(_driver.Id, SuggestedGameName);

                await _seriesProcessor.AddDriverToSeries(new CreateSeriesDriverModel
                {
                    SeriesId = SeriesId,
                    DriverId = _driver.Id,
                    DriverNumber = _number,
                    TeamId = _teamId
                });
            }
            else
            {
                await _seriesProcessor.EditSeriesDriver(new EditSeriesDriverModel
                {
                    SeriesId = SeriesId,
                    DriverId = _driver.Id,
                    DriverNumber = _number,
                    TeamId = _teamId
                });
            }

            MudDialog?.Close();
        }

        private async Task Remove()
        {
            var results = await ResultProcessor.CountResults(driverId: DriverId, seriesId: SeriesId);
            var consequences = results == 0
                ? "The driver itself is not deleted, and can be added again."
                : $"Their {results} race result(s) in this series no longer count for the driver and team standings. Adding the driver again brings them back.";

            if (!await DialogService.ConfirmLoss($"Remove {_driver?.Name} from this series?", consequences, "Remove")) return;

            await _seriesProcessor.RemoveDriverFromSeries(SeriesId, DriverId!.Value);
            MudDialog?.Close();
        }
    }
}
