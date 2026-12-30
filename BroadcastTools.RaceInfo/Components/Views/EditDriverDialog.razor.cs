using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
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

        public string? GameName { get; set; }

        public string? Nickname { get; set; }

        protected override async Task OnInitializedAsync()
        {
            if (DriverId != null)
            {
                var driverInfo = await _driverProcessor.GetDriver(DriverId.Value);
                
                Name = driverInfo.Name;
                FlagCode = driverInfo.FlagCode;
                GameName = driverInfo.GameName;
                Nickname = driverInfo.Nickname;
            }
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
                    GameName = GameName ?? string.Empty,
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
                GameName = GameName,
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
