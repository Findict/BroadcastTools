using BroadcastTools.Ams2;
using BroadcastTools.RaceInfo.Ams2;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views;

/// <summary>Shows what is going on in the game, and who of the drivers in it we don't know yet.</summary>
public partial class LiveSessionPanel
{
    private const int NewDriverKey = -1;

    private List<(string GameName, Driver? Suggestion)> _unlinked = [];
    private List<Driver> _notInSeries = [];
    private bool _isBusy;

    [Parameter] public SerieDetails? Serie { get; set; }

    /// <summary>Every driver in the database.</summary>
    [Parameter] public IReadOnlyList<Driver> Drivers { get; set; } = [];

    /// <summary>A driver was linked, added, or put in the series.</summary>
    [Parameter] public EventCallback OnDriversChanged { get; set; }

    /// <summary>Asks for the graphic of a driver.</summary>
    [Parameter] public EventCallback<int> OnShowDriver { get; set; }

    [Inject] private LiveRace Live { get; set; } = default!;

    [Inject] private IDriverProcessor DriverProcessor { get; set; } = default!;

    private LiveSnapshot Current => Live.Current;

    private string SessionTitle => Current.Session switch
    {
        SessionType.None => "In the menu",
        SessionType.FormationLap => "Formation lap",
        SessionType.TimeAttack => "Time attack",
        _ => Current.Session.ToString(),
    };

    private string SessionDetails => string.Join(" - ", new[]
    {
        Current.Track,
        Current is { Session: SessionType.Race, Lap: { } lap }
            ? Current.TotalLaps is { } total ? $"Lap {Math.Min(lap, total)} of {total}" : $"Lap {lap}"
            : null,
        Current.TimeRemaining is { } left ? $"{(int)left.TotalMinutes}:{left.Seconds:00} left" : null,
        Current.Session != SessionType.None ? $"{Current.Drivers.Count + Current.UnnamedCars} drivers" : null,
    }.Where(s => !string.IsNullOrEmpty(s)));

    protected override void OnInitialized() => Live.Updated += OnLiveUpdated;

    protected override void OnParametersSet() => UpdateNames();

    private void OnLiveUpdated() => _ = InvokeAsync(() =>
    {
        UpdateNames();
        StateHasChanged();
    });

    private void UpdateNames()
    {
        // Including those who left the race: they need to be linked for the results.
        var gameNames = Current.Standings.Concat(Current.Drivers)
            .Select(d => d.Name)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var present = gameNames.Select(FindDriver).OfType<Driver>().ToList();
        var available = Drivers.Except(present).ToList();

        _unlinked = gameNames.Where(n => FindDriver(n) == null).Select(n => (n, FindSuggestion(n, available))).ToList();
        _notInSeries = Serie == null ? [] : present.Where(d => !IsInSeries(d)).ToList();
    }

    private Driver? FindSuggestion(string gameName, List<Driver> available)
    {
        // Someone in this series is far more likely than anyone else with a similar name.
        foreach (var candidates in new[] { available.Where(IsInSeries), available })
        {
            var id = NameMatcher.FindBest(gameName, candidates.Select(d => KeyValuePair.Create(d.Id, d.Name ?? string.Empty)));

            if (id != null) return available.First(d => d.Id == id);
        }

        return null;
    }

    private Driver? FindDriver(string gameName) => Drivers.FirstOrDefault(d => string.Equals(d.GameName, gameName, StringComparison.OrdinalIgnoreCase));

    private bool IsInSeries(Driver driver) => Serie?.Participants.Any(p => p.DriverId == driver.Id) == true;

    private Task Link(int driverId, string gameName) => ChangeDrivers(() => DriverProcessor.LinkGameName(driverId, gameName));

    private Task LinkAllSuggestions() => ChangeDrivers(async () =>
    {
        // The same driver can be the best guess for two names, which is for the user to sort out.
        foreach (var suggestions in _unlinked.Where(u => u.Suggestion != null).GroupBy(u => u.Suggestion!.Id).Where(g => g.Count() == 1).ToList())
        {
            await DriverProcessor.LinkGameName(suggestions.Key, suggestions.Single().GameName);
        }
    });

    private async Task ChooseDriver(string gameName)
    {
        var newName = NameMatcher.RemoveTag(gameName);
        var parameters = new DialogParameters<SelectionDialog>
        {
            {
                x => x.Items,
                Drivers.OrderByDescending(IsInSeries).ThenBy(d => d.Name)
                    .Select(d => new SelectionDialogViewModel { Key = d.Id, DisplayValue = d.GameName == null ? d.Name ?? "" : $"{d.Name} (now {d.GameName})" })
                    .Prepend(new SelectionDialogViewModel { Key = NewDriverKey, DisplayValue = $"New driver: {newName}" })
                    .ToList()
            }
        };
        var dialog = await DialogService.ShowAsync<SelectionDialog>($"Who is {gameName}?", parameters);

        if (await dialog.Result is not { Canceled: false, Data: int driverId }) return;

        if (driverId == NewDriverKey)
        {
            await ChangeDrivers(() => DriverProcessor.AddDriver(new CreateDriverModel { Name = newName, GameName = gameName }));
        }
        else
        {
            await Link(driverId, gameName);
        }
    }

    private async Task AddToSeries(Driver driver)
    {
        if (Serie == null) return;

        var dialog = await DialogService.ShowAsync<EditSeriesDriverDialog>("Add driver", new DialogParameters<EditSeriesDriverDialog>
        {
            { x => x.SeriesId, Serie.Id },
            { x => x.SuggestedDriverId, driver.Id },
            { x => x.CurrentParticipantIds, Serie.Participants.Select(d => d.DriverId).ToList() },
        });

        await dialog.Result;
        await OnDriversChanged.InvokeAsync();
    }

    private async Task ChangeDrivers(Func<Task> change)
    {
        _isBusy = true;

        try
        {
            await change();
            await OnDriversChanged.InvokeAsync();
        }
        finally
        {
            _isBusy = false;
        }
    }

    public void Dispose() => Live.Updated -= OnLiveUpdated;
}
