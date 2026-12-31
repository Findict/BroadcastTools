using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.Extensions.FileProviders;

namespace BroadcastTools.RaceInfo;

/// <summary>Serves the logos of teams and series from the database.</summary>
public static class TeamLogos
{
    /// <summary>The address contains the version, so browsers can cache a logo and still notice a new one.</summary>
    public static string? GetUrl(Team? team) => team?.LogoVersion == null ? null : GetUrl(team.LogoId!.Value, team.LogoVersion);

    public static string? GetUrl(SerieDetails? serie) => serie?.LogoVersion == null ? null : GetUrl(serie.LogoId!.Value, serie.LogoVersion);

    public static string GetUrl(int logoId, string version) => $"teamlogos/{logoId}?v={version}";

    public static void MapTeamLogos(this WebApplication app) =>
        app.MapGet("/teamlogos/{logoId:int}", async (int logoId, ILogoProcessor logoProcessor, HttpResponse response) =>
        {
            var logo = await logoProcessor.GetImage(logoId);

            if (logo == null) return Results.NotFound();

            response.Headers.CacheControl = "public, max-age=31536000, immutable";

            return Results.File(logo, GetImageType(logo));
        });

    /// <summary>By the first bytes. Everything that someone chooses in this app becomes a PNG, but the website has others too.</summary>
    public static string GetImageType(ReadOnlySpan<byte> image) =>
        image.StartsWith("RIFF"u8) ? "image/webp"
        : image.StartsWith((ReadOnlySpan<byte>)[0xff, 0xd8, 0xff]) ? "image/jpeg"
        : "image/png";

    /// <summary>Only right after logos moved to the database, so logos removed later don't come back.</summary>
    public static bool NeedImport(IEnumerable<string> appliedMigrations) => appliedMigrations.Any(m => m.EndsWith("_AddTeamLogos"));

    /// <summary>Only right after series got a logo of their own. Before that, all of them were shown with the same one.</summary>
    public static bool NeedSeriesLogo(IEnumerable<string> appliedMigrations) => appliedMigrations.Any(m => m.EndsWith("_AddSeriesLogo"));

    /// <summary>Gives the series that are already there the logo that they were shown with.</summary>
    public static async Task SetSeriesLogo(ISeriesProcessor seriesProcessor, ILogoProcessor logoProcessor, IFileProvider webRoot)
    {
        if ((await seriesProcessor.GetSeriesAsync()).Count == 0) return;

        var image = await Read(webRoot.GetFileInfo("assets/SSR_Round_Logo_300.png"));
        var logoId = (await logoProcessor.FindByImage(image))?.Id
            ?? await logoProcessor.AddLogo(new CreateLogoModel { Name = "SemiSlickRacing", Image = image });

        await logoProcessor.SetForAllSeries(logoId);
    }

    /// <summary>Copies the logos that used to be files named after the id of their team.</summary>
    public static async Task ImportFiles(ITeamProcessor teamProcessor, ILogoProcessor logoProcessor, IFileProvider webRoot)
    {
        foreach (var team in await teamProcessor.GetTeams())
        {
            var file = webRoot.GetFileInfo($"assets/teams/t-{team.Id}.png");

            if (!file.Exists) continue;

            var data = await Read(file);
            var logoId = (await logoProcessor.FindByImage(data))?.Id
                ?? await logoProcessor.AddLogo(new CreateLogoModel { Name = team.Name ?? $"Team {team.Id}", Image = data });

            await teamProcessor.SetLogo(team.Id, logoId);
        }
    }

    private static async Task<byte[]> Read(IFileInfo file)
    {
        await using var stream = file.CreateReadStream();
        using var data = new MemoryStream();
        await stream.CopyToAsync(data);

        return data.ToArray();
    }
}
