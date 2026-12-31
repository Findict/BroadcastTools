using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class SeriesEdit : ComponentBase
{
    private SeriesFormModel _seriesForm = new();
    private SeriesProgress? _progress;
    private bool _isSaved;
    private List<Logo> _logos = [];

    [Parameter] public int? Id { get; set; }

    [Inject] private ISeriesProcessor SeriesProcessor { get; set; } = default!;

    [Inject] private ILogoProcessor LogoProcessor { get; set; } = default!;

    [Inject] private NavigationManager Navigation { get; set; } = default!;

    [Inject] private IDialogService DialogService { get; set; } = default!;

    private Logo? SelectedLogo => _logos.Find(l => l.Id == _seriesForm.LogoId);

    /// <summary>At least one result has to count.</summary>
    private int MaxDroppedRaces => _progress?.Serie.Races.Count is { } races and > 0 ? races - 1 : 99;

    private bool IsChanged => _progress == null
        || _seriesForm.Title != _progress.Serie.Title
        || _seriesForm.ShortName != _progress.Serie.ShortName
        || (_seriesForm.DroppedRaces ?? 0) != _progress.Serie.DroppedRaces
        || _seriesForm.LogoId != _progress.Serie.LogoId;

    private bool CanSave => IsChanged && !string.IsNullOrWhiteSpace(_seriesForm.Title);

    private bool ChangesStandings => _progress is { HasStarted: true } && (_seriesForm.DroppedRaces ?? 0) != _progress.Serie.DroppedRaces;

    private string DroppedRacesExplanation => (_seriesForm.DroppedRaces ?? 0) switch
    {
        0 => "Every result counts for the driver standings.",
        1 => "The worst result of each driver doesn't count for the driver standings. Team standings count everything.",
        var number => $"The worst {number} results of each driver don't count for the driver standings. Team standings count everything.",
    };

    // Also when only the id changes, which happens after creating a series.
    protected override async Task OnParametersSetAsync()
    {
        _progress = null;
        _seriesForm = new SeriesFormModel();
        _isSaved = false;
        _logos = await LogoProcessor.GetLogos();

        if (Id == null) return;

        await RefreshData();
        ResetForm();
    }

    private async Task RefreshData()
    {
        if (await SeriesProcessor.GetSerieAsync(Id) is { } serie) _progress = new SeriesProgress(serie);
    }

    private void ResetForm() => _seriesForm = new SeriesFormModel
    {
        Title = _progress?.Serie.Title,
        ShortName = _progress?.Serie.ShortName,
        DroppedRaces = _progress?.Serie.DroppedRaces ?? 0,
        LogoId = _progress?.Serie.LogoId,
    };

    private async Task ChooseLogo()
    {
        var chosen = await SelectionDialog<int?>.Show(DialogService, "Choose a logo", SelectionItems.ForLogos(_logos), _seriesForm.LogoId);

        if (chosen == null) return;

        if (chosen.Value != SelectionItems.NewLogo)
        {
            _seriesForm.LogoId = chosen.Value;
            return;
        }

        if (await EditLogoDialog.Show(DialogService) is not { } newLogoId) return;

        _logos = await LogoProcessor.GetLogos();
        _seriesForm.LogoId = newLogoId;
    }

    private List<SerieDriver> GetDrivers(int? teamId) =>
        [.. _progress!.Serie.Participants.Where(p => p.Team?.Id == teamId).OrderBy(p => p.DriverNumber ?? int.MaxValue).ThenBy(p => p.Name)];

    private string? GetRaceDetails(Race race) =>
        _progress!.GetWinner(race) is { } winner ? $"Won by {winner.Name}"
        : race == _progress.NextRace ? "Next race"
        : GivesPoints(race) ? null
        : "No points";

    private static bool GivesPoints(Race race) =>
        race.ScoringTable is { } table && (table.FastestLapPoints > 0 || table.Table?.Any(p => p.Points > 0) == true);

    private async Task SubmitSeriesAsync()
    {
        // Enter also gets here, even when the button is disabled.
        if (!CanSave) return;

        if (Id == null)
        {
            var createdSeriesId = await SeriesProcessor.CreateSeries(_seriesForm.ToCreateModel());
            Navigation.NavigateTo($"/Series/Edit/{createdSeriesId}");
            return;
        }

        await SeriesProcessor.EditSeries(_seriesForm.ToEditModel(Id.Value));
        await RefreshData();
        ResetForm();
        _isSaved = true;
    }

    private Task EditRace(int? raceId) => Edit<EditSeriesRaceDialog>(raceId == null ? "Add race" : "Edit race", new DialogParameters<EditSeriesRaceDialog>
    {
        { x => x.SeriesId, Id!.Value },
        { x => x.RaceId, raceId },
    });

    private Task EditDriver(int? driverId, int? teamId = null) => Edit<EditSeriesDriverDialog>(driverId == null ? "Add driver" : "Edit driver", new DialogParameters<EditSeriesDriverDialog>
    {
        { x => x.SeriesId, Id!.Value },
        { x => x.DriverId, driverId },
        { x => x.SuggestedTeamId, teamId },
    });

    private Task EditTeam(int? teamId) => Edit<EditSeriesTeamDialog>(teamId == null ? "Add team" : "Edit team", new DialogParameters<EditSeriesTeamDialog>
    {
        { x => x.SeriesId, Id!.Value },
        { x => x.TeamId, teamId },
    });

    private async Task Edit<TDialog>(string title, DialogParameters parameters) where TDialog : IComponent
    {
        var dialog = await DialogService.ShowAsync<TDialog>(title, parameters);

        await dialog.Result;
        await RefreshData();
    }
}

internal class SeriesFormModel
{
    public string? Title { get; set; }

    public string? ShortName { get; set; }

    public int? DroppedRaces { get; set; } = 0;

    public int? LogoId { get; set; }

    public EditSeriesModel ToEditModel(int id) => new()
    {
        Id = id,
        Title = Title!,
        ShortName = ShortName!,
        DroppedRaces = DroppedRaces ?? 0,
        LogoId = LogoId,
    };

    public CreateSeriesModel ToCreateModel() => new()
    {
        Title = Title!,
        ShortName = ShortName!,
        DroppedRaces = DroppedRaces ?? 0,
        LogoId = LogoId,
    };
}
