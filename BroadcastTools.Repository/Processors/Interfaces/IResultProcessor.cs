using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface IResultProcessor
    {
        Task<bool> ApplyResults(RaceResults results);

        /// <summary>
        /// The results of a race, a driver, or a driver in a race, by date and then by position. Includes drivers
        /// who have been taken out of the series since.
        /// </summary>
        Task<List<RaceRecord>> GetResults(int? driverId = null, int? raceId = null);

        /// <summary>Counts stored results, to tell what deleting something would affect. Filters can be combined.</summary>
        Task<int> CountResults(int? driverId = null, int? raceId = null, int? teamId = null, int? seriesId = null);
    }
}
