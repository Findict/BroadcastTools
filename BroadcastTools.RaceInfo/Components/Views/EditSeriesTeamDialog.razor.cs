using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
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

        [Inject] private IResultProcessor ResultProcessor { get; set; } = default!;

        [Inject] private ILogoProcessor LogoProcessor { get; set; } = default!;

        private List<Logo> _logos = [];
        private int? _logoId;
        
        public string? Name { get; set; }
        public string? FlagCode { get; set; }
        public string? TeamColor { get; set; }
        
        protected override async Task OnInitializedAsync()
        {
            _logos = await LogoProcessor.GetLogos();

            if (TeamId.HasValue)
            {
                var teamInfo = await _teamProcessor.GetTeam(TeamId.Value);
                Name = teamInfo.Name;
                FlagCode = teamInfo.FlagCode;
                TeamColor = teamInfo.Color;
                _logoId = teamInfo.LogoId;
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
                    Color = TeamColor,
                    LogoId = _logoId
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
                Color = TeamColor,
                LogoId = _logoId
            };
            
            await _seriesProcessor.EditTeam(editModel);
            MudDialog?.Close();
        }

        private async Task AddLogo()
        {
            var newLogoId = await EditLogoDialog.Show(DialogService);

            if (newLogoId == null) return;

            _logos = await LogoProcessor.GetLogos();
            _logoId = newLogoId;
        }

        private static string GetTitle(Logo logo) => string.IsNullOrEmpty(logo.Description) ? logo.Name : $"{logo.Name}: {logo.Description}";

        private async Task Delete()
        {
            var results = await ResultProcessor.CountResults(teamId: TeamId);
            var consequences = "Its drivers become reserve drivers. "
                + (results == 0 ? "" : $"They keep their points from {results} race result(s), but the points of the team are lost. ")
                + "This can't be undone.";

            if (!await DialogService.Confirm($"Delete {Name}?", consequences)) return;

            await _teamProcessor.DeleteTeam(TeamId!.Value);
            MudDialog?.Close();
        }

        private void Cancel() => MudDialog?.Cancel();
    }
}
