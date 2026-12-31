using System.Globalization;
using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.Repository.Models.Output;
using MudBlazor;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>What the dialogs to choose a series, race or team show.</summary>
internal static class SelectionItems
{
    public static List<SelectionItem<int>> ForSeries(IEnumerable<Serie> series) =>
    [
        .. series.Select(s => new SelectionItem<int>(s.Id, s.Title ?? "")
        {
            Subtitle = s.FirstRace == null ? "No races yet" : $"{Month(s.FirstRace)} – {Month(s.LastRace)}",
            Note = s.ShortName,
        })
    ];

    public static List<SelectionItem<int>> ForRaces(SerieDetails serie)
    {
        var progress = new SeriesProgress(serie);

        return
        [
            .. serie.Races.Select(r => new SelectionItem<int>(r.Id, r.Title)
            {
                Badge = r.RoundNumber?.ToString(),
                FlagCode = r.FlagCode,
                Subtitle = r.StartTime?.ToString("d MMMM yyyy, HH:mm", CultureInfo.InvariantCulture),
                Note = progress.HasResults(r) ? "Has results" : r == progress.NextRace ? "Next" : null,
            })
        ];
    }

    /// <summary>The teams a driver can race for, with who is in them right now.</summary>
    public static List<SelectionItem<int?>> ForTeams(SerieDetails serie, IReadOnlyCollection<DriverDropItemViewModel> drivers, int driverId)
    {
        var ownTeamId = serie.Participants.FirstOrDefault(p => p.DriverId == driverId)?.Team?.Id;

        return
        [
            .. serie.Teams.OrderBy(t => t.Name).Select(t => new SelectionItem<int?>(t.Id, t.Name ?? "")
            {
                Color = t.Color ?? "black",
                LogoUrl = TeamLogos.GetUrl(t),
                FlagCode = t.FlagCode,
                Subtitle = string.Join(", ", drivers.Where(d => d.LiveTeam?.Id == t.Id && d.Id != driverId && d.Column != DriverStateColumn.NotPresent).Select(d => d.Name)),
                Note = t.Id == ownTeamId ? "Own team" : null,
            }),
            new SelectionItem<int?>(null, "No team") { Icon = Icons.Material.Filled.Block, Subtitle = "No team gets the points" },
        ];
    }

    /// <summary>What choosing to add a new logo returns.</summary>
    public const int NewLogo = -1;

    public static List<SelectionItem<int?>> ForLogos(IEnumerable<Logo> logos) =>
    [
        new SelectionItem<int?>(null, "No logo") { Icon = Icons.Material.Filled.Block },
        new SelectionItem<int?>(NewLogo, "New logo") { Icon = Icons.Material.Filled.Add },
        .. logos.OrderByDescending(l => l.Series.Count).Select(l => new SelectionItem<int?>(l.Id, l.Name)
        {
            Color = l.LatestColor,
            LogoUrl = TeamLogos.GetUrl(l.Id, l.Version),
            Subtitle = l.Description,
        }),
    ];

    private static string? Month(DateTime? date) => date?.ToString("MMMM yyyy", CultureInfo.InvariantCulture);
}
