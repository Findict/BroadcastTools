using BroadcastTools.RaceInfo.Components.Thumbnails;
using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class ThumbnailGenerator : ComponentBase
{
    private List<Serie> _series = [];
    private SerieDetails? _selectedSerie;
    private Race? _selectedRace;
    private string _template = ThumbnailTemplate.All.Keys.First();
    private string? _backgroundUrl;
    private string? _error;
    private bool _saving;

    private InputFile? _fileInput;
    private ElementReference _thumbnail;
    private IJSObjectReference? _module;

    [Inject]
    private IDialogService DialogService { get; set; } = default!;

    [Inject]
    private ISeriesProcessor SeriesProcessor { get; set; } = default!;

    [Inject]
    private SettingsStore Settings { get; set; } = default!;

    [Inject]
    private IJSRuntime JS { get; set; } = default!;

    private Dictionary<string, object> TemplateParameters => new()
    {
        [nameof(ThumbnailTemplate.Model)] = new ThumbnailModel
        {
            SeriesTitle = _selectedSerie?.Title,
            RaceTitle = _selectedRace?.Title,
            RoundNumber = _selectedRace?.RoundNumber,
            FlagCode = _selectedRace?.FlagCode,
        }
    };

    protected override async Task OnInitializedAsync()
    {
        _series = await SeriesProcessor.GetSeriesAsync();

        var rememberedSerie = _series.FirstOrDefault(s => s.Id == Settings.SelectedSeriesId);

        if (rememberedSerie != null) await LoadSeries(rememberedSerie.Id);
    }

    private async Task SelectSeries()
    {
        var selectedId = await Select("Select series", _series.Select(s => new SelectionDialogViewModel { Key = s.Id, DisplayValue = s.Title ?? string.Empty }));

        if (selectedId == null) return;

        Settings.SelectedSeriesId = selectedId;
        await LoadSeries(selectedId.Value);
    }

    private async Task LoadSeries(int id)
    {
        _selectedSerie = await SeriesProcessor.GetSerieAsync(id);
        _selectedRace = _selectedSerie.Races
            .OrderBy(r => r.StartTime)
            .FirstOrDefault(r => r.StartTime >= DateTime.Now.AddHours(-12));
    }

    private async Task SelectRace()
    {
        if (_selectedSerie == null) return;

        var selectedId = await Select("Select race", _selectedSerie.Races.Select(r => new SelectionDialogViewModel { Key = r.Id, DisplayValue = r.Title }));

        if (selectedId == null) return;

        _selectedRace = _selectedSerie.Races.FirstOrDefault(r => r.Id == selectedId);
    }

    private async Task<int?> Select(string title, IEnumerable<SelectionDialogViewModel> items)
    {
        var parameters = new DialogParameters<SelectionDialog> { { x => x.Items, items.ToList() } };
        var dialog = await DialogService.ShowAsync<SelectionDialog>(title, parameters);
        var result = await dialog.Result;

        return result is { Canceled: false, Data: int selectedId } ? selectedId : null;
    }

    private Task OnImagePicked() => RunInBrowser(async module =>
    {
        _backgroundUrl = await module.InvokeAsync<string?>("useImage", _fileInput!.Element);
    });

    private async Task Save()
    {
        _saving = true;

        await RunInBrowser(module => module.InvokeVoidAsync("save", _thumbnail, $"{_selectedSerie?.ShortName}-round-{_selectedRace?.RoundNumber}.png").AsTask());

        _saving = false;
    }

    private async Task RunInBrowser(Func<IJSObjectReference, Task> action)
    {
        _error = null;

        try
        {
            _module ??= await JS.InvokeAsync<IJSObjectReference>("import", "./js/thumbnails.js");
            await action(_module);
        }
        catch (JSException e)
        {
            _error = $"That didn't work. The image library is loaded from the internet, so check your connection. ({e.Message})";
        }
    }

    public async ValueTask DisposeAsync()
    {
        try
        {
            if (_module != null) await _module.DisposeAsync();
        }
        catch (JSDisconnectedException)
        {
            // The browser tab is already gone, and the module with it.
        }
    }
}
