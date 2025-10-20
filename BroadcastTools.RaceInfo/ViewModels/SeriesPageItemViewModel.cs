using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.ViewModels;

public class SeriesPageItemViewModel
{
    private readonly NavigationManager _navigation;

    public SeriesPageItemViewModel(NavigationManager navigation, Serie serieResult)
    {
        _navigation = navigation;
        this.Id = serieResult.Id;
        this.ShortName = serieResult.ShortName;
        this.Title = serieResult.Title;
    }

    public int Id { get; set; }

    public string? ShortName { get; set; }

    public string? Title { get; set; }

    public Task EditSeries()
    {
        _navigation.NavigateTo($"/Series/Edit/{Id}");
        
        return Task.CompletedTask;
    }
}