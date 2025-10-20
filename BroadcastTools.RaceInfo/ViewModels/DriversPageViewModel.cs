using System.Collections;
using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.ViewModels;

public class DriversPageViewModel
{
    private readonly NavigationManager _navigation;
    private readonly IDriverProcessor _driverProcessor;
    private readonly IDialogService _dialogService;

    public DriversPageViewModel(NavigationManager navigation, IDriverProcessor driverProcessor, IDialogService dialogService)
    {
        _navigation = navigation;
        _driverProcessor = driverProcessor;
        _dialogService =  dialogService;
    }
    
    public IEnumerable<DriversPageItemViewModel> Drivers { get; private set; }
    
    public delegate Task AsyncEventHandler(object sender, EventArgs e);
    
    public event AsyncEventHandler UpdateView;

    public async Task LoadDrivers()
    {
        var localDrivers = await _driverProcessor.GetDrivers();
        Drivers = localDrivers.Select(d => new DriversPageItemViewModel(_navigation, _dialogService, d)).ToList();

        foreach (var driver in Drivers)
        {
            driver.DriverUpdated += (o, e) => LoadDrivers();
        }
        
        UpdateView?.Invoke(this, EventArgs.Empty);
    }

    public async Task AddDriver()
    {
        var parameters = new DialogParameters<EditDriverDialog>();

        var dialogReference = await _dialogService.ShowAsync<EditDriverDialog>("Create Driver", parameters, new DialogOptions { MaxWidth = MaxWidth.Medium });

        await dialogReference.Result;
        
        await LoadDrivers();
    }
}