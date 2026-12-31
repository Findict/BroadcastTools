using BroadcastTools.RaceInfo.SignalR;
using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Models.Import;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.RaceInfo.Website;

/// <summary>Replaces everything in this app by what is on the website, in two steps so someone can first see what that means.</summary>
public class WebsiteImport(
    WebsiteClient website,
    DriverInfoDbContext dbContext,
    ISeriesProcessor seriesProcessor,
    SettingsStore settings,
    PreloadStore preloadStore,
    DataReplacedNotifier notifier,
    NavigationManager navigation,
    ILogger<WebsiteImport> logger)
{
    private const int DownloadsAtOnce = 6;

    public WebsiteLeague? League { get; private set; }

    /// <summary>Gets everything but the pictures, and tells what is only in this app.</summary>
    public async Task<ImportComparison> Compare()
    {
        League = await website.GetLeague();

        return await DatabaseReplacer.Compare(dbContext, League);
    }

    /// <returns>The path of the backup.</returns>
    public async Task<string> Replace()
    {
        var league = League ?? throw new InvalidOperationException("Compare first.");
        var images = await GetImages(league);

        try
        {
            var selectedTitle = (await seriesProcessor.GetSeriesAsync()).Find(s => s.Id == settings.SelectedSeriesId)?.Title;
            var backup = await DatabaseReplacer.Replace(dbContext, league, images);

            // From here on everything has the ids of the website.
            settings.SelectedSeriesId = selectedTitle == null ? null : league.Seasons.Find(s => s.Title == selectedTitle)?.Id;
            preloadStore.Latest = null;
            notifier.Notify(navigation);

            return backup;
        }
        catch (Exception e) when (e is DbUpdateException or SqliteException or IOException or UnauthorizedAccessException or FormatException or InvalidOperationException)
        {
            logger.LogError(e, "Could not replace the database by what is on the website.");
            throw new WebsiteException("The data could not be saved, so nothing in this app has changed.");
        }
    }

    private async Task<Dictionary<string, byte[]>> GetImages(WebsiteLeague league)
    {
        var images = new Dictionary<string, byte[]>();

        foreach (var versions in league.Logos.Select(l => l.Version).Distinct().Chunk(DownloadsAtOnce))
        {
            foreach (var (version, image) in versions.Zip(await Task.WhenAll(versions.Select(website.GetLogo)))) images[version] = image;
        }

        return images;
    }
}

/// <summary>Tells the other open pages that everything they show, and all ids they know, are from before.</summary>
public class DataReplacedNotifier
{
    /// <summary>With the navigation of the page that did it, which takes care of itself.</summary>
    public event Action<NavigationManager>? Replaced;

    public void Notify(NavigationManager source) => Replaced?.Invoke(source);
}
