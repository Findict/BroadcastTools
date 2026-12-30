using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface IDriverProcessor
    {
        Task<Driver?> GetDriver(int id);

        Task<List<Driver>> GetDrivers();

        /// <summary>Every driver by name, with the races they did and the series they are in.</summary>
        Task<List<DriverOverview>> GetDriverOverviews();

        Task<bool> AddDriver(CreateDriverModel model);

        Task<bool> UpdateDriver(EditDriverModel model);

        /// <summary>Remembers who is behind a name in the game. Whoever had that name before loses it.</summary>
        /// <summary>The series they are in or have results in, the latest first.</summary>
        Task<List<int>> GetSeriesIds(int driverId);

        Task LinkGameName(int driverId, string gameName);

        /// <summary>Deletes a driver everywhere, including all of their results.</summary>
        Task DeleteDriver(int id);
    }
}