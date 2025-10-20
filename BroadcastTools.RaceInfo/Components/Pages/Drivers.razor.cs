using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class Drivers : ComponentBase
{
    protected override async Task OnInitializedAsync()
    {
        await base.OnInitializedAsync();
        
        ViewModel.UpdateView += OnUpdate;

        await ViewModel.LoadDrivers();
    }

    private async Task OnUpdate(object? sender, EventArgs e)
    {
        await InvokeAsync(StateHasChanged);
    }

    private Task AddSeries()
    {
        Navigation.NavigateTo("/Drivers/Edit");
        
        return Task.CompletedTask;
    }
}