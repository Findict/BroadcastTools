using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface IDriverProcessor
    {
        Task<Driver?> GetDriver(int id);

        Task<List<Driver>> GetDrivers();

        Task<bool> AddDriver(CreateDriverModel model);

        Task<bool> UpdateDriver(EditDriverModel model);

        /// <summary>Deletes a driver everywhere, including all of their results.</summary>
        Task DeleteDriver(int id);
    }
}