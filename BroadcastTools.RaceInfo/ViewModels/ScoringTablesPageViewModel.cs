using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.ViewModels;

public class ScoringTablesPageViewModel
{
    private readonly NavigationManager _navigation;
    private readonly IScoringTableProcessor _scoringTableProcessor;

    public ScoringTablesPageViewModel(NavigationManager navigation, IScoringTableProcessor scoringTableProcessor)
    {
        _navigation = navigation;
        _scoringTableProcessor = scoringTableProcessor;
    }
    
    public IEnumerable<ScoringTablesPageItemViewModel> ScoringTableItems { get; private set; }

    public delegate Task AsyncEventHandler(object sender, EventArgs e);
    
    public event AsyncEventHandler UpdateView;

    public Task AddScoringTable()
    {
        throw new NotImplementedException();
    }

    public async Task LoadScoringTablesAsync()
    {
        var scoringTables = await _scoringTableProcessor.GetScoringTables();
        ScoringTableItems = scoringTables.Select(d => new ScoringTablesPageItemViewModel(_navigation, d)).ToList();
        
        UpdateView?.Invoke(this, EventArgs.Empty);
    }
}

public class ScoringTablesPageItemViewModel
{
    private NavigationManager _navigation;

    public ScoringTablesPageItemViewModel(NavigationManager navigation, ScoringTableSummaryResult scoringTableSummaryResult)
    {
        _navigation = navigation;
        this.Id = scoringTableSummaryResult.Id;
        this.Name = scoringTableSummaryResult.Name;
    }

    public int Id { get; set; }

    public string Name { get; set; }

    public async Task EditScoringTable()
    {
        
    }
}