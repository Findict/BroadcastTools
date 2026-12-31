using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;

namespace BroadcastTools.RaceInfo.Website;

/// <summary>Publishes a season in two steps, so nothing changes on the website before someone has seen what.</summary>
public class SeasonPublisher(WebsiteClient website, ISeriesProcessor seriesProcessor, IResultProcessor resultProcessor, IDriverProcessor driverProcessor, ILogoProcessor logoProcessor)
{
    private SeasonUpload? _upload;

    /// <summary>What publishing would change.</summary>
    public async Task<PublishResult> Compare(int seriesId)
    {
        _upload = null;

        var serie = await seriesProcessor.GetSerieAsync(seriesId) ?? throw new WebsiteException("This series no longer exists.");
        var results = new List<RaceRecord>();

        foreach (var race in serie.Races)
        {
            results.AddRange(await resultProcessor.GetResults(raceId: race.Id));
        }

        var upload = SeasonUpload.Create(serie, results, await driverProcessor.GetDrivers(), await logoProcessor.GetLogos());
        var difference = await website.Publish(upload);

        for (var i = 0; i < upload.Logos.Count; i++)
        {
            if (difference.MissingLogos.Contains(upload.Logos[i].Id)) upload.Logos[i] = upload.Logos[i] with { Image = await logoProcessor.GetImage(upload.Logos[i].Id) };
        }

        _upload = upload with { Version = difference.Version };

        return difference;
    }

    /// <summary>Saves exactly what <see cref="Compare"/> told, or nothing when the website has changed since.</summary>
    public Task<PublishResult> Publish() => website.Publish(_upload ?? throw new InvalidOperationException("Compare first."));
}
