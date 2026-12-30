using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces;

public interface ICarSpecProcessor
{
    Task<List<CarSpecUsage>> GetCarSpecs();

    /// <returns>The id of the new car type.</returns>
    Task<int> AddCarSpec(CreateCarSpecModel model);

    /// <summary>Changes a car type for every team that drives it.</summary>
    Task EditCarSpec(EditCarSpecModel model);

    /// <summary>Deletes a car type. The teams that drive it are left without one.</summary>
    Task DeleteCarSpec(int id);
}
