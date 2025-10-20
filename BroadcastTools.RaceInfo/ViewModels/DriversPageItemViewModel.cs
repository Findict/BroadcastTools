using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.ViewModels;

public class DriversPageItemViewModel
{
    private readonly NavigationManager _navigation;
    private readonly IDialogService _dialogService;

    public DriversPageItemViewModel(NavigationManager navigation, IDialogService dialogService, Driver driver)
    {
        _navigation = navigation;
        _dialogService = dialogService;
        this.Id = driver.Id;
        this.Name = driver.Name;
        this.FlagCode = driver.FlagCode;
    }
    
    public delegate Task AsyncEventHandler(object sender, EventArgs e);
    
    public event AsyncEventHandler DriverUpdated;

    public int Id { get; set; }

    public string? Name { get; set; }

    public string? FlagCode { get; set; }

    public async Task EditDriver()
    {
        var parameters = new DialogParameters<EditDriverDialog>
        {
            { x => x.DriverId, Id },
        };

        var dialogReference = await _dialogService.ShowAsync<EditDriverDialog>("Edit Driver", parameters, new DialogOptions { MaxWidth = MaxWidth.Medium });

        await dialogReference.Result;
        
        DriverUpdated.Invoke(this, new EventArgs());
    }
}