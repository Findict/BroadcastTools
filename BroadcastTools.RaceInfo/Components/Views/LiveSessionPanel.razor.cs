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

    /// <summary>Whether the graphic of a driver is on air, as asking for it again takes it off.</summary>
    [Parameter] public bool IsDriverOnAir { get; set; }

    /// <summary>Asks for the info card of a driver.</summary>
    [Parameter] public EventCallback<int> OnShowCard { get; set; }

    /// <summary>Whether the info card of a driver is on air, as asking for it again takes it off.</summary>
    [Parameter] public bool IsCardOnAir { get; set; }

    [Inject] private LiveRace Live { get; set; } = default!;

    [Inject] private IDriverProcessor DriverProcessor { get; set; } = default!;

    private LiveSnapshot Current => Live.Current;

    private void ChooseTyre(string driver, string? tyreName, TyreCompound tyre)
    {
        if (tyreName == null)
        {
            Live.SetTyre(driver, tyre);
            return;
        }

        // Something chosen for just this driver would hide what the name now means.
        Live.SetTyre(driver, null);
        Live.LinkTyre(tyreName, tyre);
    }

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
        var present = gameNames.Select(FindDriver).OfType<Driver>().Distinct().ToList();
        var available = Drivers.Except(present).ToList();

        _unlinked = gameNames.Where(n => FindDriver(n) == null).Select(n => (n, FindSuggestion(n, available))).ToList();
        _notInSeries = Serie == null ? [] : present.Where(d => !IsInSeries(d)).ToList();
    }

    private Driver? FindSuggestion(string gameName, List<Driver> available)
    {
        // Someone in this series is far more likely than anyone else with a similar name.
        foreach (var candidates in new[] { available.Where(IsInSeries), available })
        {
            var id = NameMatcher.FindBest(gameName, candidates.SelectMany(d => d.GameNames.Prepend(d.Name ?? string.Empty), (d, name) => KeyValuePair.Create(d.Id, name)));

            if (id != null) return available.First(d => d.Id == id);
        }

        return null;
    }

    private Driver? FindDriver(string gameName) => Drivers.FirstOrDefault(d => d.HasGameName(gameName));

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
        var items = Drivers.OrderByDescending(IsInSeries).ThenBy(d => d.Name)
            .Select(d => new SelectionItem<int>(d.Id, d.Name ?? "")
            {
                FlagCode = d.FlagCode,
                Subtitle = d.GameNames.Count == 0 ? null : $"In the game: {string.Join(", ", d.GameNames)}",
                Keywords = string.Join(" ", d.GameNames),
                Group = IsInSeries(d) ? "In this series" : "Other drivers",
            })
            .Prepend(new SelectionItem<int>(NewDriverKey, $"New driver: {newName}") { Icon = Icons.Material.Filled.PersonAdd })
            .ToList();
        var chosen = await SelectionDialog<int>.Show(DialogService, $"Who is {gameName}?", items, hasCurrent: false);

        if (chosen == null) return;

        var driverId = chosen.Value;

        if (driverId == NewDriverKey && Serie != null)
        {
            await AddToSeries(new DialogParameters<EditSeriesDriverDialog>
            {
                { x => x.StartWithNew, true },
                { x => x.SuggestedName, newName },
                { x => x.SuggestedGameName, gameName },
            });
        }
        else if (driverId == NewDriverKey)
        {
            await ChangeDrivers(() => DriverProcessor.AddDriver(new CreateDriverModel { Name = newName, GameNames = [gameName] }));
        }
        else
        {
            await Link(driverId, gameName);
        }
    }

    private Task AddToSeries(Driver driver) => AddToSeries(new DialogParameters<EditSeriesDriverDialog>
    {
        { x => x.SuggestedDriverId, driver.Id },
    });

    private async Task AddToSeries(DialogParameters<EditSeriesDriverDialog> parameters)
    {
        if (Serie == null) return;

        if (await EditSeriesDriverDialog.ShowToAdd(DialogService, Serie, parameters)) await OnDriversChanged.InvokeAsync();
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
