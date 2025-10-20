using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces;

public interface ISeriesProcessor
{
    Task<List<Serie>> GetSeriesAsync();
    
    Task<SerieDetails> GetSerieAsync (int? id);
    
    Task<bool> EditSeries(EditSeriesModel seriesForm);
    
    Task<int?> CreateSeries(CreateSeriesModel seriesForm);

    Task<bool> AddRace(CreateSeriesRaceModel seriesRaceForm);
    
    Task<bool> EditRace(EditSeriesRaceModel seriesRaceForm);
    
    Task<bool> AddTeam(CreateSeriesTeamModel seriesTeamForm);
    
    Task<bool> EditTeam(EditSeriesTeamModel seriesTeamForm);
    
    Task<bool> AddDriverToSeries(CreateSeriesDriverModel seriesDriverForm);
    
    Task<bool> EditSeriesDriver(EditSeriesDriverModel seriesDriverForm);
    
    Task<SeriesDriverResult> GetSeriesDriver(int seriesId, int driverId);
}