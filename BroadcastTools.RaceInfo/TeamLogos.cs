using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.Extensions.FileProviders;

namespace BroadcastTools.RaceInfo;

/// <summary>Serves team logos from the database.</summary>
public static class TeamLogos
{
    /// <summary>The address contains the version, so browsers can cache a logo and still notice a new one.</summary>
    public static string? GetUrl(Team? team) => team?.LogoVersion == null ? null : $"teamlogos/{team.Id}?v={team.LogoVersion}";

    public static void MapTeamLogos(this WebApplication app) =>
        app.MapGet("/teamlogos/{teamId:int}", async (int teamId, ITeamProcessor teamProcessor, HttpResponse response) =>
        {
            var logo = await teamProcessor.GetLogo(teamId);

            if (logo == null) return Results.NotFound();

            response.Headers.CacheControl = "public, max-age=31536000, immutable";

            return Results.File(logo, "image/png");
        });

    /// <summary>Only right after logos moved to the database, so logos removed later don't come back.</summary>
    public static bool NeedImport(IEnumerable<string> appliedMigrations) => appliedMigrations.Any(m => m.EndsWith("_AddTeamLogos"));

    /// <summary>Copies the logos that used to be files named after the id of their team.</summary>
    public static async Task ImportFiles(ITeamProcessor teamProcessor, IFileProvider webRoot)
    {
        foreach (var team in await teamProcessor.GetTeams())
        {
            var file = webRoot.GetFileInfo($"assets/teams/t-{team.Id}.png");

            if (!file.Exists) continue;

            await using var stream = file.CreateReadStream();
            using var image = new MemoryStream();
            await stream.CopyToAsync(image);

            await teamProcessor.SetLogo(team.Id, image.ToArray());
        }
    }
}
