using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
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

        [Parameter] public List<int> CurrentParticipantIds { get; set; } = [];
        
        [Inject] private IDriverProcessor _driverProcessor { get; set; }

        [Inject] private ITeamProcessor _teamProcessor { get; set; }
        
        [Inject] private ISeriesProcessor _seriesProcessor { get; set; }

        [Inject] private IResultProcessor ResultProcessor { get; set; } = default!;
        
        public List<SelectionDialogViewModel> Drivers { get; set; } = [];
        public List<SelectionDialogViewModel> Teams { get; set; } = [];
        public SelectionDialogViewModel? SelectedDriver { get; set; }
        public SelectionDialogViewModel? SelectedTeam { get; set; }
        
        public int DriverNumber { get; set; }

        protected override async Task OnInitializedAsync()
        {
            Drivers = (await _driverProcessor.GetDrivers()).Where(d => !CurrentParticipantIds.Contains(d.Id))
                .Select(d => new SelectionDialogViewModel()
            {
                DisplayValue = d.Name,
                Key = d.Id
            }).ToList();
            Teams = (await _teamProcessor.GetSeriesTeams(SeriesId)).Select(d => new SelectionDialogViewModel()
            {
                DisplayValue = d.Name,
                Key = d.Id
            }).ToList();

            SelectedDriver = Drivers.FirstOrDefault(d => d.Key == SuggestedDriverId);

            if (DriverId != null)
            {
                var seriesDriverInfo = await _seriesProcessor.GetSeriesDriver(SeriesId, DriverId.Value);

                var driverSelectItem = Drivers.FirstOrDefault(d => d.Key == seriesDriverInfo.DriverId);
                
                SelectedDriver = driverSelectItem;
                DriverNumber = seriesDriverInfo.DriverNumber;
                if (seriesDriverInfo.TeamId != null)
                {
                    SelectedTeam = Teams.FirstOrDefault(t => t.Key == seriesDriverInfo.TeamId.Value);
                }
            }
        }
        
        private async Task Submit()
        {
            if (SelectedDriver == null) return;

            if (DriverId == null)
            {
                var createModel = new CreateSeriesDriverModel
                {
                    SeriesId = SeriesId,
                    DriverId = SelectedDriver.Key,
                    DriverNumber = DriverNumber,
                    TeamId = SelectedTeam?.Key
                };
                await _seriesProcessor.AddDriverToSeries(createModel);
                MudDialog?.Close();
                return;
            }
            
            var editModel = new EditSeriesDriverModel
            {
                SeriesId = SeriesId,
                DriverId = SelectedDriver.Key,
                DriverNumber = DriverNumber,
                TeamId = SelectedTeam?.Key
            };
            await _seriesProcessor.EditSeriesDriver(editModel);
            MudDialog?.Close();
        }

        private async Task Remove()
        {
            var results = await ResultProcessor.CountResults(driverId: DriverId, seriesId: SeriesId);
            var consequences = results == 0
                ? "The driver itself is not deleted, and can be added again."
                : $"Their {results} race result(s) in this series no longer count for the driver and team standings. Adding the driver again brings them back.";

            if (!await DialogService.Confirm($"Remove {SelectedDriver?.DisplayValue} from this series?", consequences, "Remove")) return;

            await _seriesProcessor.RemoveDriverFromSeries(SeriesId, DriverId!.Value);
            MudDialog?.Close();
        }

        private void Cancel() => MudDialog?.Cancel();
    }
}
