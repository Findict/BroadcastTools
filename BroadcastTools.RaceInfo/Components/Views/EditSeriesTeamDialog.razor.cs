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

        [Inject] private ICarSpecProcessor CarSpecProcessor { get; set; } = default!;

        private List<Logo> _logos = [];
        private int? _logoId;
        private List<CarSpecUsage> _carSpecs = [];
        private int? _carSpecId;

        /// <summary>Anything longer gets a warning, as it may not fit in every graphic.</summary>
        private const int LongName = 20;

        private Logo? SelectedLogo => _logos.FirstOrDefault(l => l.Id == _logoId);

        private List<string> SuggestedColors => SelectedLogo?.Teams
            .Select(t => t.Color)
            .OfType<string>()
            .Where(c => !string.Equals(c, TeamColor, StringComparison.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() ?? [];

        public string? Name { get; set; }
        public string? FlagCode { get; set; }
        public string? TeamColor { get; set; }
        
        protected override async Task OnInitializedAsync()
        {
            _logos = await LogoProcessor.GetLogos();
            _carSpecs = await CarSpecProcessor.GetCarSpecs();

            if (TeamId.HasValue)
            {
                var teamInfo = await _teamProcessor.GetTeam(TeamId.Value);
                Name = teamInfo.Name;
                FlagCode = teamInfo.FlagCode;
                TeamColor = teamInfo.Color;
                _logoId = teamInfo.LogoId;
                _carSpecId = teamInfo.CarSpec?.Id;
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
                    LogoId = _logoId,
                    CarSpecId = _carSpecId,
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
                LogoId = _logoId,
                CarSpecId = _carSpecId,
            };
            
            await _seriesProcessor.EditTeam(editModel);
            MudDialog?.Close();
        }

        /// <summary>The colour comes along with the logo, unless someone picked another one for this team.</summary>
        private void ChooseLogo(Logo logo)
        {
            var isOwnColor = !string.IsNullOrEmpty(TeamColor)
                && SelectedLogo?.Teams.Any(t => string.Equals(t.Color, TeamColor, StringComparison.OrdinalIgnoreCase)) != true;

            _logoId = logo.Id;

            if (!isOwnColor && logo.LatestColor != null) TeamColor = logo.LatestColor;
        }

        private async Task AddLogo()
        {
            var newLogoId = await EditLogoDialog.Show(DialogService);

            if (newLogoId == null) return;

            _logos = await LogoProcessor.GetLogos();
            _logoId = newLogoId;
        }

        private async Task EditCarType(CarSpecUsage? carSpec)
        {
            var savedId = await EditCarTypeDialog.Show(DialogService, carSpec);

            _carSpecs = await CarSpecProcessor.GetCarSpecs();

            if (savedId != null) _carSpecId = savedId;
            // It may have been deleted.
            else if (_carSpecs.All(c => c.Id != _carSpecId)) _carSpecId = null;
        }

        private static string GetTitle(Logo logo) => string.IsNullOrEmpty(logo.Description) ? logo.Name : $"{logo.Name}: {logo.Description}";

        private async Task Delete()
        {
            var results = await ResultProcessor.CountResults(teamId: TeamId);
            var consequences = "Its drivers become reserve drivers. "
                + (results == 0 ? "" : $"They keep their points from {results} race result(s), but the points of the team are lost. ")
                + "This can't be undone.";

            if (!await DialogService.ConfirmLoss($"Delete {Name}?", consequences)) return;

            await _teamProcessor.DeleteTeam(TeamId!.Value);
            MudDialog?.Close();
        }
    }
}
