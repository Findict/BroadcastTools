using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface IRaceProcessor
    {
        Task<List<RaceInfo>> GetRaces();
    }
}
