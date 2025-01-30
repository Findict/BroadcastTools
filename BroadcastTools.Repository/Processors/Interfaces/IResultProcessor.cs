using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface IResultProcessor
    {
        Task<List<Driver>> ApplyResults(RaceResults results);
    }
}
