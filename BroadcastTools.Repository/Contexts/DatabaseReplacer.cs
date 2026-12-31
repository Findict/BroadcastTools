using System.Globalization;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Import;
using BroadcastTools.Repository.Processors;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts;

/// <summary>Replaces the whole database by what the website has.</summary>
public static class DatabaseReplacer
{
    private const int Busy = 5;
    private const int Locked = 6;

    /// <summary>Finds what is in this app but not on the website, by name. It doesn't look for smaller differences.</summary>
    public static async Task<ImportComparison> Compare(DriverInfoDbContext current, WebsiteLeague league)
    {
        var seasons = league.Seasons.ToDictionary(s => s.Id, s => Simplify(s.Title));
        var racesDone = league.Results.Select(r => r.RaceId).ToHashSet();
        var results = league.Races.Where(r => racesDone.Contains(r.Id)).Select(r => (seasons.GetValueOrDefault(r.SeasonId), Simplify(r.Title))).ToHashSet();
        var drivers = league.Drivers.Select(d => Simplify(d.Name)).ToHashSet();

        var ownSeries = await current.Series.Select(s => s.Title).ToListAsync();
        var ownResults = await current.Races.Where(r => r.Results!.Any()).Select(r => new { r.Title, Series = r.Series!.Title, r.Series.ShortName }).ToListAsync();
        var ownDrivers = await current.Drivers.Select(d => d.Name).ToListAsync();
        var isEmpty = ownSeries.Count == 0 && ownDrivers.Count == 0 && !await current.ScoringTables.AnyAsync() && !await current.Logos.AnyAsync();

        return new ImportComparison(
            isEmpty,
            [.. ownSeries.Where(t => !seasons.ContainsValue(Simplify(t))).Select(t => t ?? "")],
            [.. ownResults.Where(r => !results.Contains((Simplify(r.Series), Simplify(r.Title)))).Select(r => $"{r.Title} ({r.ShortName ?? r.Series})")],
            [.. ownDrivers.Where(n => !drivers.Contains(Simplify(n))).Select(n => n ?? "").Order()]);
    }

    /// <summary>
    /// Fills a new database, and only then makes a backup of the current one and replaces it. When anything goes wrong,
    /// the current one is still as it was.
    /// </summary>
    /// <param name="images">The image of each logo, by its version.</param>
    /// <returns>The path of the backup.</returns>
    public static async Task<string> Replace(DriverInfoDbContext current, WebsiteLeague league, IReadOnlyDictionary<string, byte[]> images)
    {
        var connection = (SqliteConnection)current.Database.GetDbConnection();
        var newPath = DatabaseMigrator.GetPath(connection) + ".new";
        var options = new DbContextOptionsBuilder<DriverInfoDbContext>()
            .UseSqlite(new SqliteConnectionStringBuilder { DataSource = newPath, Pooling = false }.ConnectionString)
            .Options;

        // Starts empty, also when an earlier attempt was cut off.
        await File.WriteAllBytesAsync(newPath, []);

        try
        {
            await using var database = new DriverInfoDbContext(options);
            await database.Database.MigrateAsync();

            Fill(database, league, images, await LocalKnowledge.Load(current));
            await database.SaveChangesAsync();

            var backup = DatabaseMigrator.BackUp(connection);
            await CopyOver((SqliteConnection)database.Database.GetDbConnection(), connection);
            current.ChangeTracker.Clear();

            return backup;
        }
        finally
        {
            File.Delete(newPath);
            File.Delete(newPath + "-journal");
        }
    }

    /// <summary>All at once: until it is done, others still see everything as it was.</summary>
    private static async Task CopyOver(SqliteConnection source, SqliteConnection target)
    {
        await source.OpenAsync();
        await target.OpenAsync();

        try
        {
            for (var attempt = 1; ; attempt++)
            {
                try
                {
                    source.BackupDatabase(target);
                    return;
                }
                catch (SqliteException e) when (e.SqliteErrorCode is Busy or Locked && attempt < 20)
                {
                    // Another page is just reading something.
                    await Task.Delay(100);
                }
            }
        }
        finally
        {
            await target.CloseAsync();
        }
    }

    private static void Fill(DriverInfoDbContext database, WebsiteLeague league, IReadOnlyDictionary<string, byte[]> images, LocalKnowledge local)
    {
        var seasons = league.Seasons.ToDictionary(s => s.Id, s => s.Title);
        var versions = new HashSet<string>();
        var usedNames = new HashSet<string>();

        foreach (var logo in league.Logos)
        {
            // The website has smaller images, so the one that is here already looks better.
            var image = local.Images.GetValueOrDefault((Simplify(logo.Name), Simplify(logo.Description)));

            // Every image can only be there once.
            if (image == null || !versions.Add(LogoProcessor.GetVersion(image)))
            {
                image = images[logo.Version];
                versions.Add(LogoProcessor.GetVersion(image));
            }

            database.Logos.Add(new DbLogo
            {
                Id = logo.Id,
                Name = logo.Name,
                Description = logo.Description,
                Version = LogoProcessor.GetVersion(image),
                Image = new DbLogoImage { Data = image },
            });
        }

        database.ScoringTables.AddRange(league.ScoringTables.Select(t => new DbScoringTable
        {
            Id = t.Id,
            Name = t.Name,
            FastestLapPoints = t.FastestLapPoints,
            Scorings = [.. t.Points.Select((points, i) => new DbScoring { Position = i + 1, Points = points })],
        }));

        database.AddRange(local.CarTypes);

        database.Series.AddRange(league.Seasons.Select(s => new DbSeries
        {
            Id = s.Id,
            Title = s.Title,
            ShortName = s.ShortName,
            DroppedRaces = s.DroppedRaces,
            LogoId = s.LogoId,
        }));

        database.Teams.AddRange(league.Teams.Select(t => new DbTeam
        {
            Id = t.Id,
            SeriesId = t.SeasonId,
            Name = t.Name,
            Color = t.Color,
            FlagCode = t.FlagCode,
            LogoId = t.LogoId,
            CarSpecId = local.CarTypeOfTeam.GetValueOrDefault((Simplify(seasons.GetValueOrDefault(t.SeasonId)), Simplify(t.Name))),
        }));

        database.Drivers.AddRange(league.Drivers.Select(d => new DbDriver
        {
            Id = d.Id,
            Name = d.Name,
            Nickname = d.Nickname,
            FlagCode = d.FlagCode,
            GameNames = [.. local.GameNames[Simplify(d.Name)].Where(usedNames.Add).Select(name => new DbDriverGameName { Name = name })],
        }));

        database.SeriesEntry.AddRange(league.Entries.Select(e => new DbSeriesEntry
        {
            SeriesId = e.SeasonId,
            DriverId = e.DriverId,
            DriverNumber = e.DriverNumber,
            TeamId = e.TeamId,
        }));

        database.Races.AddRange(league.Races.Select(r => new DbRace
        {
            Id = r.Id,
            SeriesId = r.SeasonId,
            Title = r.Title,
            RoundNumber = r.RoundNumber,
            FlagCode = r.FlagCode,
            Laps = r.Laps,
            StartTime = r.StartTime == null ? null : DateTime.ParseExact(r.StartTime, "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
            ScoringTableId = r.ScoringTableId,
        }));

        var finalPositions = (league.FinalPositions ?? []).ToDictionary(f => (f.RaceId, f.DriverId));

        database.DriverResults.AddRange(league.Results.Select(r => new DbDriverResult
        {
            RaceId = r.RaceId,
            DriverId = r.DriverId,
            TeamId = r.TeamId,
            Position = r.Position,
            FinalPosition = finalPositions.GetValueOrDefault((r.RaceId, r.DriverId))?.Position,
            IsDisqualified = finalPositions.GetValueOrDefault((r.RaceId, r.DriverId))?.IsDisqualified ?? false,
            HadFastestLap = r.FastestLap,
            Status = r.Status == "dnf" ? "Dnf" : "Driving",
        }));
    }

    private static string Simplify(string? text) => text?.Trim().ToLowerInvariant() ?? "";

    /// <summary>What only this app knows, and what still belongs to something with the same name afterwards.</summary>
    private record LocalKnowledge(
        ILookup<string, string> GameNames,
        List<DbCarSpec> CarTypes,
        Dictionary<(string Series, string Team), int?> CarTypeOfTeam,
        Dictionary<(string Name, string Description), byte[]> Images)
    {
        public static async Task<LocalKnowledge> Load(DriverInfoDbContext current)
        {
            var gameNames = await current.DriverGameNames.Select(n => new { Driver = n.Driver.Name, n.Name }).ToListAsync();
            var carTypes = await current.Set<DbCarSpec>().AsNoTracking().ToListAsync();
            var teams = await current.Teams.Where(t => t.CarSpecId != null).Select(t => new { Series = t.Series.Title, t.Name, t.CarSpecId }).ToListAsync();
            var logos = await current.Logos.Select(l => new { l.Name, l.Description, l.Image!.Data }).ToListAsync();

            return new LocalKnowledge(
                gameNames.ToLookup(n => Simplify(n.Driver), n => n.Name),
                carTypes,
                teams.DistinctBy(t => (Simplify(t.Series), Simplify(t.Name))).ToDictionary(t => (Simplify(t.Series), Simplify(t.Name)), t => t.CarSpecId),
                logos.DistinctBy(l => (Simplify(l.Name), Simplify(l.Description))).ToDictionary(l => (Simplify(l.Name), Simplify(l.Description)), l => l.Data));
        }
    }
}
