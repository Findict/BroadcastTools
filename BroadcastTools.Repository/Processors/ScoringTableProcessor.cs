using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors;

public class ScoringTableProcessor : IScoringTableProcessor
{
    private readonly DriverInfoDbContext _dbContext;

    public ScoringTableProcessor(DriverInfoDbContext dbContext)
    {
        _dbContext = dbContext;
    }
    
    public async Task<List<ScoringTableSummaryResult>> GetScoringTables()
    {
        var tables = await _dbContext.ScoringTables.Select(t => new ScoringTableSummaryResult
        {
            Id = t.Id,
            Name = t.Name,
            FastestLapPoints = t.FastestLapPoints,
            Points = t.Scorings.OrderBy(s => s.Position).Select(s => s.Points).ToList(),
        }).ToListAsync();
        var races = (await _dbContext.Races
            .Where(r => r.ScoringTableId != null)
            .Select(r => new { r.ScoringTableId, r.SeriesId, r.StartTime, Series = r.Series!.ShortName ?? r.Series.Title })
            .ToListAsync()).ToLookup(r => r.ScoringTableId);

        foreach (var table in tables)
        {
            table.Series = races[table.Id]
                .GroupBy(r => r.SeriesId)
                .OrderByDescending(s => s.Max(r => r.StartTime))
                .Select(s => new ScoringTableSeries(s.First().Series ?? "", s.Count()))
                .ToList();
        }

        return [.. tables
            .OrderByDescending(t => t.Series.Count > 0)
            .ThenByDescending(t => races[t.Id].Max(r => r.StartTime))
            .ThenBy(t => t.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    public async Task<ScoringTableResult> GetScoringTable(int scoringTableId)
    {
        var dbResult = await _dbContext.ScoringTables.AsNoTracking().Include(s => s.Scorings).FirstOrDefaultAsync(t => t.Id == scoringTableId);

        if (dbResult == null) return null;
        
        return new ScoringTableResult
        {
            Name = dbResult.Name,
            FastestLapPoints = dbResult.FastestLapPoints,
            Scorings = dbResult.Scorings.ToDictionary(t => t.Position, t => t.Points)
        };
    }

    public async Task<bool> CreateScoringTable(CreateScoringTableModel createModel)
    {
        _dbContext.ScoringTables.Add(new DbScoringTable
        {
            Name = createModel.Name,
            FastestLapPoints = createModel.FastestLapPoints,
            Scorings = createModel.Points.Select((points, i) => new DbScoring { Position = i + 1, Points = points }).ToList(),
        });

        return await _dbContext.SaveChangesAsync() > 0;
    }

    public async Task<bool> UpdateScoringTable(EditScoringTableModel editModel)
    {
        var table = await _dbContext.ScoringTables.Include(t => t.Scorings).FirstOrDefaultAsync(t => t.Id == editModel.Id);

        if (table?.Scorings == null) return false;

        table.Name = editModel.Name;
        table.FastestLapPoints = editModel.FastestLapPoints;

        table.Scorings.RemoveAll(s => s.Position > editModel.Points.Count);

        foreach (var (i, points) in editModel.Points.Index())
        {
            var scoring = table.Scorings.FirstOrDefault(s => s.Position == i + 1);

            if (scoring != null)
            {
                scoring.Points = points;
            }
            else
            {
                table.Scorings.Add(new DbScoring { Position = i + 1, Points = points });
            }
        }

        await _dbContext.SaveChangesAsync();

        return true;
    }

    public async Task<bool> DeleteScoringTable(int scoringTableId)
    {
        await using var transaction = await _dbContext.Database.BeginTransactionAsync();

        if (await _dbContext.Races.AnyAsync(r => r.ScoringTableId == scoringTableId)) return false;

        await _dbContext.Set<DbScoring>().Where(s => s.TableId == scoringTableId).ExecuteDeleteAsync();
        var deleted = await _dbContext.ScoringTables.Where(t => t.Id == scoringTableId).ExecuteDeleteAsync();

        await transaction.CommitAsync();

        return deleted > 0;
    }

    public async Task<ScoringTableUsage> GetUsage(int scoringTableId)
    {
        var races = await _dbContext.Races
            .Where(r => r.ScoringTableId == scoringTableId)
            .Select(r => new { HasResults = r.Results!.Any(), Series = r.Series!.Title })
            .ToListAsync();
        var racesWithResults = races.Where(r => r.HasResults).ToList();

        return new ScoringTableUsage(races.Count, racesWithResults.Count, racesWithResults.Select(r => r.Series ?? "").Distinct().ToList());
    }
}
