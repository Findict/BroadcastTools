using BroadcastTools.Repository.Processors.Interfaces;

namespace BroadcastTools.RaceInfo;

/// <summary>
/// Loads a series once in the background when the app starts. The first use of the database takes about a second,
/// because the queries still have to be prepared, and this way the first page doesn't have to wait for all of it.
/// </summary>
public class DatabaseWarmUp(IServiceScopeFactory scopeFactory, SettingsStore settings, ILogger<DatabaseWarmUp> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var seriesProcessor = scope.ServiceProvider.GetRequiredService<ISeriesProcessor>();

            // Which series it is makes no difference, as long as there is one.
            var series = await seriesProcessor.GetSeriesAsync();
            var serie = series.FirstOrDefault(s => s.Id == settings.SelectedSeriesId) ?? series.FirstOrDefault();

            if (serie != null) await seriesProcessor.GetSerieAsync(serie.Id);
        }
        catch (Exception e)
        {
            // Only a head start: an exception here would otherwise close the app.
            logger.LogWarning(e, "Could not warm up the database.");
        }
    }
}
