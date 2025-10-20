using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class Series : ComponentBase
{
    protected override async Task OnInitializedAsync()
    {
        await base.OnInitializedAsync();
        
        ViewModel.UpdateView += OnUpdate;

        await ViewModel.LoadSeries();
    }

    private async Task OnUpdate(object? sender, EventArgs e)
    {
        await InvokeAsync(StateHasChanged);
    }

    private Task AddSeries()
    {
        Navigation.NavigateTo("/Series/Edit");
        
        return Task.CompletedTask;
    }
}