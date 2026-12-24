using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using MudBlazor;

namespace BroadcastTools.RaceInfo.ViewModels;

public class ScoringTablesPageViewModel(IScoringTableProcessor scoringTableProcessor, IDialogService dialogService)
{
    public IReadOnlyList<ScoringTableSummaryResult> ScoringTables { get; private set; } = [];

    public async Task LoadScoringTablesAsync()
    {
        ScoringTables = await scoringTableProcessor.GetScoringTables();
    }

    /// <summary>Opens a table for editing, or a new one when no id is given.</summary>
    public async Task EditScoringTable(int? id)
    {
        var parameters = new DialogParameters<EditScoringTableDialog> { { x => x.ScoringTableId, id } };
        var dialogReference = await dialogService.ShowAsync<EditScoringTableDialog>(
            id == null ? "New scoring table" : "Edit scoring table",
            parameters,
            new DialogOptions { MaxWidth = MaxWidth.Small, FullWidth = true });

        await dialogReference.Result;
        await LoadScoringTablesAsync();
    }
}
