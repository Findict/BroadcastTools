using System.Collections;
using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class SeriesEdit : ComponentBase
{
    private SeriesFormModel _seriesForm = new SeriesFormModel();
    
    [Parameter] public int? Id { get; set; }
    
    [Inject] private ISeriesProcessor _seriesProcessor { get; set; }
    
    [Inject] private NavigationManager _navigation { get; set; }
    
    [Inject] private IDialogService _dialogService { get; set; }

    public List<SerieDriver> Drivers { get; set; } = [];
    
    public List<Race> Races { get; set; } = [];
    
    public List<Team> Teams { get; set; } = [];

    protected override async Task OnInitializedAsync()
    {
        if (Id != null)
        {
            await RefreshData();
        }
        
        await base.OnInitializedAsync();
    }

    private async Task RefreshData()
    {
        var serie = await _seriesProcessor.GetSerieAsync(Id);

        _seriesForm.Title = serie.Title;
        _seriesForm.ShortName = serie.ShortName;

        Drivers = serie.Participants;
        Races = serie.Races;
        Teams = serie.Teams;
    }

    private async Task SubmitSeriesAsync(EventArgs arg)
    {
        if (this.Id != null)
        {
            var success = await _seriesProcessor.EditSeries(_seriesForm.ToEditModel(this.Id.Value));
            if (success) _navigation.NavigateTo("/Series");
            return;
        }
        
        var createdSeriesId = await _seriesProcessor.CreateSeries(_seriesForm.ToCreateModel());
        if (createdSeriesId != null) _navigation.NavigateTo($"/Series/Edit/{createdSeriesId}");
    }

    private async Task AddRace(int? raceId)
    {
        if (Id == null) return;
        
        var dialogReference = await _dialogService.ShowAsync<EditSeriesRaceDialog>(raceId == null ? "Add race" : "Edit race", new DialogParameters<EditSeriesRaceDialog>
        {
            { x => x.SeriesId, Id.Value },
            { x => x.RaceId, raceId },
        });
        
        var result = await dialogReference.Result;

        await RefreshData();
    }

    private async Task AddDriver(int? driverId)
    {
        if (Id == null) return;
        
        var dialogReference = await _dialogService.ShowAsync<EditSeriesDriverDialog>(driverId == null ? "Add driver" : "Edit driver", new DialogParameters<EditSeriesDriverDialog>
        {
            { x => x.SeriesId, Id.Value },
            { x => x.DriverId, driverId },
            { x => x.CurrentParticipantIds, Drivers.Select(d => d.DriverId).Except([ driverId ?? -1 ]).ToList() },
        });
        
        var result = await dialogReference.Result;
        
        await RefreshData();
    }

    private async Task AddTeam(int? teamId)
    {
        if (Id == null) return;
        
        var dialogReference = await _dialogService.ShowAsync<EditSeriesTeamDialog>(teamId == null ? "Add team" : "Edit team", new DialogParameters<EditSeriesTeamDialog>
        {
            { x => x.SeriesId, Id.Value },
            { x => x.TeamId, teamId },
        });
        
        var result = await dialogReference.Result;
        
        await RefreshData();
    }
}

internal class SeriesFormModel
{
    public string Title { get; set; }
    
    public string ShortName { get; set; }

    public EditSeriesModel ToEditModel(int? id) => new()
        {
            Id = id,
            Title = this.Title,
            ShortName = this.ShortName,
        };

    public CreateSeriesModel ToCreateModel() => new()
        {
            Title = this.Title,
            ShortName = this.ShortName,
        };
}
