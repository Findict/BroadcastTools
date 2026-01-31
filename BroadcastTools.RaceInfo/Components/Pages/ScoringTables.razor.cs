using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class ScoringTables : ComponentBase
{
    protected override async Task OnInitializedAsync()
    {
        await base.OnInitializedAsync();
        
        ViewModel.UpdateView += OnUpdate;

        await ViewModel.LoadScoringTablesAsync();
    }

    private async Task OnUpdate(object? sender, EventArgs e)
    {
        await InvokeAsync(StateHasChanged);
    }

    private Task EditScoringTable(int id)
    {
        throw new NotImplementedException();
    }
}