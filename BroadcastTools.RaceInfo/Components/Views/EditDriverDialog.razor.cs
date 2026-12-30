using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class EditDriverDialog
    {
        [CascadingParameter]
        private IMudDialogInstance? MudDialog { get; set; }

        [Parameter] public int? DriverId { get; set; }
        
        [Inject] private IDriverProcessor _driverProcessor { get; set; }

        [Inject] private IResultProcessor ResultProcessor { get; set; } = default!;

        public string? Name { get; set; }

        public string? FlagCode { get; set; }

        public string? Nickname { get; set; }

        // There is always at least one field.
        private List<string> _gameNames = [""];
        private ElementReference _gameNameInput;
        private bool _hasNewGameName;
        private List<Driver> _otherDrivers = [];

        /// <summary>Warns about names that are taken away from someone else.</summary>
        private string? TakenNames
        {
            get
            {
                var taken = _gameNames
                    .Select(n => (Name: n?.Trim() ?? "", Driver: _otherDrivers.Find(d => d.HasGameName(n?.Trim() ?? ""))))
                    .Where(n => n.Driver != null)
                    .Select(n => $"{n.Name} is now linked to {n.Driver!.Name}, who will lose it.")
                    .ToList();

                return taken.Count == 0 ? null : string.Join(" ", taken);
            }
        }

        protected override async Task OnInitializedAsync()
        {
            var drivers = await _driverProcessor.GetDrivers();

            _otherDrivers = drivers.Where(d => d.Id != DriverId).ToList();

            if (drivers.Find(d => d.Id == DriverId) is { } driverInfo)
            {
                Name = driverInfo.Name;
                FlagCode = driverInfo.FlagCode;
                Nickname = driverInfo.Nickname;

                if (driverInfo.GameNames.Count > 0) _gameNames = [.. driverInfo.GameNames];
            }
        }

        protected override async Task OnAfterRenderAsync(bool firstRender)
        {
            if (!_hasNewGameName) return;

            _hasNewGameName = false;
            await _gameNameInput.FocusAsync();
        }

        private void AddGameName()
        {
            _gameNames.Add("");
            _hasNewGameName = true;
        }
        
        private async Task Submit()
        {
            if (DriverId != null)
            {
                var submitForm = new EditDriverModel
                {
                    Id = DriverId.Value,
                    Name = Name,
                    FlagCode = FlagCode ?? string.Empty,
                    GameNames = _gameNames,
                    Nickname = Nickname ?? string.Empty,
                };

                await _driverProcessor.UpdateDriver(submitForm);

                MudDialog?.Close();
                return;
            }
            
            var createForm = new CreateDriverModel
            {
                Name = Name,
                FlagCode = FlagCode,
                GameNames = _gameNames,
                Nickname = Nickname,
            };

            await _driverProcessor.AddDriver(createForm);

            MudDialog?.Close();
        }

        private async Task Delete()
        {
            var results = await ResultProcessor.CountResults(driverId: DriverId);
            var consequences = results == 0
                ? $"{Name} has no race results. This can't be undone."
                : $"This also deletes {results} race result(s) of {Name}, which changes the standings. This can't be undone. To only take them out of one series, open that series instead.";

            if (!await DialogService.ConfirmLoss($"Delete {Name}?", consequences)) return;

            await _driverProcessor.DeleteDriver(DriverId!.Value);
            MudDialog?.Close();
        }
    }
}
