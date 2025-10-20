using BroadcastTools.Repository.Contexts;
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
        return await _dbContext.ScoringTables.Select(t => new ScoringTableSummaryResult
        {
            Id = t.Id,
            Name = t.Name,
        }).ToListAsync();
    }

    public async Task<ScoringTableResult> GetScoringTable(int scoringTableId)
    {
        var dbResult = await _dbContext.ScoringTables.Include(s => s.Scorings).FirstOrDefaultAsync(t => t.Id == scoringTableId);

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
        throw new NotImplementedException();
    }

    public async Task<bool> UpdateScoringTable(EditScoringTableModel editModel)
    {
        throw new NotImplementedException();
    }
}