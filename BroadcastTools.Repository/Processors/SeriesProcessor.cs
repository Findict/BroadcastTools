using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors;

public class SeriesProcessor : ISeriesProcessor
{
    private readonly DriverInfoDbContext _dbContext;

    public SeriesProcessor(DriverInfoDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<List<Serie>> GetSeriesAsync()
    {
        return await _dbContext.Series.Select(s => new Serie
        {
            Id = s.Id,
            ShortName = s.ShortName,
            Title = s.Title,
        }).ToListAsync();
    }

    public async Task<SerieDetails> GetSerieAsync(int? id)
    {
        var localSeries = await _dbContext.Series
            .Include(s => s.Entries)
                .ThenInclude(s => s.Driver)
                .ThenInclude(s => s.Results)
                .ThenInclude(s => s.Race)
            .Include(s => s.Entries).ThenInclude(s => s.Team).ThenInclude(t => t.CarSpec)
            .Include(s => s.Races)
            .Include(s => s.Teams)
            .FirstOrDefaultAsync(s => s.Id == id);

        var scoringTableIds = localSeries.Races.Select(r => r.ScoringTableId).ToList();
        var scoringTables = await _dbContext.ScoringTables.Include(s => s.Scorings)
            .Where(s => scoringTableIds.Contains(s.Id))
            .ToListAsync();

        foreach (var race in localSeries.Races)
        {
            race.ScoringTable = scoringTables.FirstOrDefault(s => s.Id == race.ScoringTableId);
        }

        var racesCompleted = localSeries.Entries.SelectMany(e =>
            e.Driver.Results.Where(res => res.Race.SeriesId == id)).DistinctBy(r => r.RaceId).Count();

        var maxRacesCounted = localSeries.Races.Count - localSeries.DroppedRaces;
        
        var calculatedResultsDictionary = localSeries.Entries.ToDictionary(e => e.DriverId,
            e =>
            {
                var driverRaceResults = e.Driver.Results.Where(res => res.Race.SeriesId == id).ToList();
                var droppedRaces = Math.Max(driverRaceResults.Count - racesCompleted + localSeries.DroppedRaces, 0);
                var countedRaces = Math.Min(e.Driver.Results.Count, maxRacesCounted);
                var racePoints = driverRaceResults.Select(res => (res.Race?.ScoringTable?.Scorings?
                    .FirstOrDefault(s => s.Position == res.Position)?.Points ?? 0) +
                    (res.HadFastestLap ? res.Race?.ScoringTable?.FastestLapPoints ?? 0 : 0)).ToList() ?? [];

                return new
                {
                    Points = racePoints.Take(countedRaces).Sum(),
                    CountbackString =
                        GetCountbackString(driverRaceResults.Select(r => r.Position)),
                    DroppedPoints = droppedRaces == 0 ? 0 : racePoints?.OrderBy(r => r).Take(droppedRaces).Sum(),
                };
            });
        
        var calculatedTeamResultsDictionary = localSeries.Teams.ToDictionary(t => t.Id,
            t => new
            {
                Points = localSeries.Entries.SelectMany(e => e.Driver.Results.Where(res => res.Race.SeriesId == id && res.TeamId == t.Id)).Sum(res => 
                        res.Race?.ScoringTable?.Scorings?
                            .FirstOrDefault(s => s.Position == res.Position)?.Points ?? 0) +
                    localSeries.Entries.SelectMany(e => e.Driver.Results.Where(res => res.Race.SeriesId == id && res.TeamId == t.Id && res.HadFastestLap))
                        .Sum(res => res.Race.ScoringTable?.FastestLapPoints) ?? 0,
                CountbackString = GetCountbackString(localSeries.Entries.SelectMany(e => e.Driver.Results.Where(res => res.Race.SeriesId == id && res.TeamId == t.Id)).Select(r => r.Position)),
            });

        return new SerieDetails()
        {
            Id = localSeries.Id,
            ShortName = localSeries.ShortName,
            Title = localSeries.Title,
            Participants =
            [
                .. localSeries.Entries.Select(e => new SerieDriver
                {
                    DriverId = e.DriverId,
                    Name = e.Driver.Name,
                    DriverNumber = e.DriverNumber,
                    FlagCode = e.Driver.FlagCode,
                    Team = e.Team != null ? new Team(e.Team) : null,
                    RacesDone = e.Driver.Results.Count(res => res.Race.SeriesId == id),
                    Points = calculatedResultsDictionary[e.DriverId].Points,
                    DroppedPoints = calculatedResultsDictionary[e.DriverId].DroppedPoints ?? 0,
                    Position = calculatedResultsDictionary.Count(cr =>
                                   cr.Value.Points > calculatedResultsDictionary[e.DriverId].Points) +
                               calculatedResultsDictionary.Count(cr =>
                                   cr.Value.Points == calculatedResultsDictionary[e.DriverId].Points &&
                                   String.Compare(cr.Value.CountbackString,
                                       calculatedResultsDictionary[e.DriverId].CountbackString,
                                       StringComparison.Ordinal) == -1) + 1,
                    Results =
                    [
                        .. e.Driver.Results.Where(res => res.Race.SeriesId == id).Select(r => new DriverResult
                        {
                            RaceId = r.RaceId,
                            TeamId = r.TeamId,
                            FastestLap = r.HadFastestLap,
                            Position = r.Position,
                            Points = r.Race.ScoringTable?.Scorings?.FirstOrDefault(s => s.Position == r.Position)
                                         ?.Points ??
                                     0
                                     + (r.HadFastestLap ? r.Race.ScoringTable?.FastestLapPoints ?? 0 : 0),
                            Status = r.Status,
                        })
                    ],
                }).OrderBy(p => p.Position)
            ],
            Teams =
            [
                .. localSeries.Teams.Select(t => new Team(t)
                {
                    Points = calculatedTeamResultsDictionary[t.Id].Points,
                    Position = calculatedTeamResultsDictionary.Count(cr =>
                                   cr.Value.Points > calculatedTeamResultsDictionary[t.Id].Points) +
                               calculatedTeamResultsDictionary.Count(cr =>
                                   cr.Value.Points == calculatedTeamResultsDictionary[t.Id].Points &&
                                   String.Compare(cr.Value.CountbackString,
                                       calculatedTeamResultsDictionary[t.Id].CountbackString,
                                       StringComparison.Ordinal) == -1) + 1,
                })
            ],
            Races = [.. localSeries.Races.Select(r => new Race(r))],
        };
    }

    public async Task<int?> CreateSeries(CreateSeriesModel seriesForm)
    {
        var newEntry = await _dbContext.Series.AddAsync(new DbSeries
        {
            Title = seriesForm.Title,
            ShortName = seriesForm.ShortName,
        });
        
        await _dbContext.SaveChangesAsync();
        
        return newEntry.Entity.Id;
    }

    public async Task<bool> EditSeries(EditSeriesModel seriesForm)
    {
        var existingSeries = await _dbContext.Series.FindAsync(seriesForm.Id);
        
        if (existingSeries == null) return false;
        
        existingSeries.Title = seriesForm.Title;
        existingSeries.ShortName = seriesForm.ShortName;

        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<bool> AddRace(CreateSeriesRaceModel seriesRaceForm)
    {
        await _dbContext.Races.AddAsync(new DbRace
        {
            SeriesId = seriesRaceForm.SeriesId,
            Title = seriesRaceForm.Title,
            RoundNumber = seriesRaceForm.RoundNumber,
            Laps = seriesRaceForm.Laps,
            FlagCode = seriesRaceForm.FlagCode,
            ScoringTableId = seriesRaceForm.ScoringTableId,
            StartTime = seriesRaceForm.StartTime
        });
        
        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<bool> EditRace(EditSeriesRaceModel seriesRaceForm)
    {
        var existingRace = await _dbContext.Races.FindAsync(seriesRaceForm.RaceId);
        
        if (existingRace == null) return false;

        existingRace.SeriesId = seriesRaceForm.SeriesId;
        existingRace.Title = seriesRaceForm.Title;
        existingRace.RoundNumber = seriesRaceForm.RoundNumber;
        existingRace.Laps = seriesRaceForm.Laps;
        existingRace.FlagCode = seriesRaceForm.FlagCode;
        existingRace.ScoringTableId = seriesRaceForm.ScoringTableId;

        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<bool> AddTeam(CreateSeriesTeamModel seriesTeamForm)
    {
        await _dbContext.Teams.AddAsync(new DbTeam
        {
            SeriesId = seriesTeamForm.SeriesId,
            Name = seriesTeamForm.Name,
            FlagCode = seriesTeamForm.FlagCode,
            Color = seriesTeamForm.Color,
        });
        
        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<bool> EditTeam(EditSeriesTeamModel seriesTeamForm)
    {
        var existingTeam = await _dbContext.Teams.FindAsync(seriesTeamForm.TeamId);
        
        if (existingTeam == null) return false;

        existingTeam.SeriesId = seriesTeamForm.SeriesId;
        existingTeam.Name = seriesTeamForm.Name;
        existingTeam.FlagCode = seriesTeamForm.FlagCode;
        existingTeam.Color = seriesTeamForm.Color;

        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<bool> AddDriverToSeries(CreateSeriesDriverModel seriesDriverForm)
    {
        await _dbContext.SeriesEntry.AddAsync(new DbSeriesEntry()
        {
            SeriesId = seriesDriverForm.SeriesId,
            DriverId = seriesDriverForm.DriverId,
            TeamId = seriesDriverForm.TeamId,
            DriverNumber = seriesDriverForm.DriverNumber,
        });
        
        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<bool> EditSeriesDriver(EditSeriesDriverModel seriesDriverForm)
    {
        var existingEntry = await _dbContext.SeriesEntry.FindAsync(seriesDriverForm.SeriesId, seriesDriverForm.DriverId);
        
        if (existingEntry == null) return false;

        existingEntry.TeamId = seriesDriverForm.TeamId;
        existingEntry.DriverNumber = seriesDriverForm.DriverNumber;

        await _dbContext.SaveChangesAsync();
        
        return true;
    }

    public async Task<SeriesDriverResult> GetSeriesDriver(int seriesId, int driverId)
    {
        var dbItem = await _dbContext.SeriesEntry
            .Include(e => e.Driver)
            .Include(e => e.Team).ThenInclude(t => t.CarSpec)
            .FirstOrDefaultAsync(d => d.SeriesId == seriesId && d.DriverId == driverId);

        return new SeriesDriverResult()
        {
            DriverId = dbItem.DriverId,
            Name = dbItem.Driver.Name,
            FlagCode = dbItem.Driver.FlagCode,
            DriverNumber = dbItem.DriverNumber,
            Team = dbItem.Team != null ? new Team(dbItem.Team) : null,
        };
    }

    private string GetCountbackString(IEnumerable<int> positionsRecord)
    {
        string result = string.Empty;

        for (int i = 1; i <= 39; i++)
        {
            result += (char)(90 - positionsRecord.Count(p => p == i));
        }

        result += (char)(90 - positionsRecord.Count(p => p == -1));

        return result;
    }
}