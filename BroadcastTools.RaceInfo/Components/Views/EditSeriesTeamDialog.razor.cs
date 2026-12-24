using BroadcastTools.RaceInfo.Extensions;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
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

        [Inject] private IResultProcessor ResultProcessor { get; set; } = default!;

        private byte[]? _newLogo;
        private bool _logoChanged;
        private string? _logoError;

        private string? LogoUrl { get; set; }
        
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
                LogoUrl = TeamLogos.GetUrl(teamInfo);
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
                await SaveLogo(await _seriesProcessor.AddTeam(createModel));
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
            await SaveLogo(TeamId.Value);
            MudDialog?.Close();
        }

        private async Task OnLogoPicked(InputFileChangeEventArgs e)
        {
            _logoError = null;

            if (!e.File.ContentType.StartsWith("image/"))
            {
                _logoError = "That file is not an image.";
                return;
            }

            try
            {
                // The browser converts any image to a small PNG, which is plenty for the overlays.
                var file = await e.File.RequestImageFileAsync("image/png", 256, 256);
                await using var stream = file.OpenReadStream();
                using var image = new MemoryStream();
                await stream.CopyToAsync(image);

                _newLogo = image.ToArray();
                _logoChanged = true;
                LogoUrl = $"data:image/png;base64,{Convert.ToBase64String(_newLogo)}";
            }
            catch (Exception exception) when (exception is IOException or JSException or TaskCanceledException)
            {
                _logoError = "That image could not be read.";
            }
        }

        private void RemoveLogo()
        {
            _newLogo = null;
            _logoChanged = true;
            LogoUrl = null;
        }

        private async Task SaveLogo(int teamId)
        {
            if (_logoChanged) await _teamProcessor.SetLogo(teamId, _newLogo);
        }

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
