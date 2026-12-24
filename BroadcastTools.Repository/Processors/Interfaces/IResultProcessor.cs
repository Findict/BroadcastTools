using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface IResultProcessor
    {
        Task<bool> ApplyResults(RaceResults results);

        /// <summary>Counts stored results, to tell what deleting something would affect. Filters can be combined.</summary>
        Task<int> CountResults(int? driverId = null, int? raceId = null, int? teamId = null, int? seriesId = null);
    }
}
