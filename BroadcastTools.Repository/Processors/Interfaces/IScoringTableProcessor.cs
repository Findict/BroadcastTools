using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces;

public interface IScoringTableProcessor
{
    /// <summary>The tables that were used last come first, the ones without races at the end.</summary>
    Task<List<ScoringTableSummaryResult>> GetScoringTables();
    
    Task<ScoringTableResult> GetScoringTable(int scoringTableId);

    Task<bool> CreateScoringTable(CreateScoringTableModel createModel);
    
    Task<bool> UpdateScoringTable(EditScoringTableModel editModel);

    /// <summary>Only deletes a table that no race uses, as the points of those races would be lost.</summary>
    Task<bool> DeleteScoringTable(int scoringTableId);

    Task<ScoringTableUsage> GetUsage(int scoringTableId);
}