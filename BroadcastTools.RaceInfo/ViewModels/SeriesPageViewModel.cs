using System.Collections;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.ViewModels;

public class SeriesPageViewModel
{
    private readonly NavigationManager _navigation;
    private readonly ISeriesProcessor _seriesProcessor;

    public SeriesPageViewModel(NavigationManager navigation, ISeriesProcessor seriesProcessor)
    {
        _navigation = navigation;
        _seriesProcessor = seriesProcessor;
    }
    
    public IEnumerable<SeriesPageItemViewModel> Series { get; private set; }
    
    public delegate Task AsyncEventHandler(object sender, EventArgs e);
    
    public event AsyncEventHandler UpdateView;

    public async Task LoadSeries()
    {
        var localSeries = await _seriesProcessor.GetSeriesAsync();
        Series = localSeries.Select(s => new SeriesPageItemViewModel(_navigation, s)).ToList();
        
        UpdateView?.Invoke(this, EventArgs.Empty);
    }

    public Task AddSeries()
    {
        _navigation.NavigateTo("/Series/Edit");
        
        return Task.CompletedTask;
    }
}