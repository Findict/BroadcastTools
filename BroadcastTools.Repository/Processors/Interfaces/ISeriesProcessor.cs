using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces;

public interface ISeriesProcessor
{
    /// <summary>Returns the active series first, then the others from the latest to the earliest, and those without dates last.</summary>
    Task<List<Serie>> GetSeriesAsync();
    
    Task<SerieDetails?> GetSerieAsync(int? id);
    
    Task<bool> EditSeries(EditSeriesModel seriesForm);
    
    Task<int?> CreateSeries(CreateSeriesModel seriesForm);

    Task<bool> AddRace(CreateSeriesRaceModel seriesRaceForm);
    
    Task<bool> EditRace(EditSeriesRaceModel seriesRaceForm);
    
    /// <returns>The id of the new team.</returns>
    Task<int> AddTeam(CreateSeriesTeamModel seriesTeamForm);
    
    Task<bool> EditTeam(EditSeriesTeamModel seriesTeamForm);
    
    /// <summary>Deletes a race and its results.</summary>
    Task DeleteRace(int raceId);

    /// <summary>
    /// Takes a driver out of a series. Results are kept but no longer count, until the driver is added again.
    /// </summary>
    Task RemoveDriverFromSeries(int seriesId, int driverId);

    Task<bool> AddDriverToSeries(CreateSeriesDriverModel seriesDriverForm);
    
    Task<bool> EditSeriesDriver(EditSeriesDriverModel seriesDriverForm);
    
    Task<SeriesDriverResult> GetSeriesDriver(int seriesId, int driverId);
}