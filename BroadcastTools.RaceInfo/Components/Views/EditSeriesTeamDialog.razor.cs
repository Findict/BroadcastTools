using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class EditSeriesTeamDialog
    {
        [CascadingParameter]
        private IMudDialogInstance? MudDialog { get; set; }

        [Parameter] public int SeriesId { get; set; }
        [Parameter] public int? TeamId { get; set; }
        
        [Inject] private ISeriesProcessor _seriesProcessor { get; set; }
        [Inject] private ITeamProcessor _teamProcessor { get; set; }
        
        public string? Name { get; set; }
        public string? FlagCode { get; set; }
        public string? TeamColor { get; set; }
        
        protected override async Task OnInitializedAsync()
        {
            if (TeamId.HasValue)
            {
                var teamInfo = await _teamProcessor.GetTeam(TeamId.Value);
                Name = teamInfo.Name;
                FlagCode = teamInfo.FlagCode;
                TeamColor = teamInfo.Color;
            }
            
            await base.OnInitializedAsync();
        }
        
        private async Task Submit()
        {
            if (TeamId == null)
            {
                var createModel = new CreateSeriesTeamModel()
                {
                    SeriesId = SeriesId,
                    Name = Name,
                    FlagCode = FlagCode,
                    Color = TeamColor
                };
                await _seriesProcessor.AddTeam(createModel);
                MudDialog?.Close();
                return;
            }
            
            var editModel = new EditSeriesTeamModel
            {
                SeriesId = SeriesId,
                TeamId = TeamId.Value,
                Name = Name,
                FlagCode = FlagCode,
                Color = TeamColor
            };
            
            await _seriesProcessor.EditTeam(editModel);
            MudDialog?.Close();
        }

        private void Cancel() => MudDialog?.Cancel();
    }
}
