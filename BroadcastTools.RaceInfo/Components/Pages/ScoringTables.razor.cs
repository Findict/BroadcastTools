using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class ScoringTables : ComponentBase
{
    protected override Task OnInitializedAsync() => ViewModel.LoadScoringTablesAsync();
}
