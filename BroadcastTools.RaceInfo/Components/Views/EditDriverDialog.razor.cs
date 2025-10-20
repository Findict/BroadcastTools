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

        public string? Name { get; set; }

        public string? FlagCode { get; set; }

        protected override async Task OnInitializedAsync()
        {
            if (DriverId != null)
            {
                var driverInfo = await _driverProcessor.GetDriver(DriverId.Value);
                
                Name = driverInfo.Name;
                FlagCode = driverInfo.FlagCode;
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
                    FlagCode = FlagCode
                };

                var editSuccess = await _driverProcessor.UpdateDriver(submitForm);
                
                if (editSuccess) MudDialog?.Close();
                return;
            }
            
            var createForm = new CreateDriverModel
            {
                Name = Name,
                FlagCode = FlagCode
            };

            var createSuccess = await _driverProcessor.AddDriver(createForm);
            if (createSuccess) MudDialog?.Close();
        }

        private void Cancel() => MudDialog?.Cancel();
    }
}
