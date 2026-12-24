using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces;

public interface IScoringTableProcessor
{
    Task<List<ScoringTableSummaryResult>> GetScoringTables();
    
    Task<ScoringTableResult> GetScoringTable(int scoringTableId);

    Task<bool> CreateScoringTable(CreateScoringTableModel createModel);
    
    Task<bool> UpdateScoringTable(EditScoringTableModel editModel);

    Task<ScoringTableUsage> GetUsage(int scoringTableId);
}