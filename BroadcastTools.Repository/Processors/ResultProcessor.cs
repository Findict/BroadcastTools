using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors
{
    public class ResultProcessor : IResultProcessor
    {
        private DriverInfoDbContext _dbContext;
        private IDriverProcessor _driverProcessor;

        public ResultProcessor(DriverInfoDbContext dbContext, IDriverProcessor driverProcessor)
        {
            _dbContext = dbContext;
            _driverProcessor = driverProcessor;
        }

        public async Task<bool> ApplyResults(RaceResults results)
        {
            // An empty submission is far more likely a mistake than a request to wipe the race.
            if (results.DriverResults == null || results.DriverResults.Count == 0) return false;

            await RemoveOmittedResults(results.RaceId, results.DriverResults.Select(r => r.DriverId).ToList());

            foreach (var result in results.DriverResults)
            {
                var existing = _dbContext.DriverResults.AsTracking()
                    .FirstOrDefault(r => r.DriverId == result.DriverId && r.RaceId == results.RaceId);

                if (existing != null)
                {
                    existing.TeamId = result.TeamId;
                    existing.Position = result.Position;
                    existing.HadFastestLap = results.FastestLapDriverId == result.DriverId;
                    existing.Status = result.Status;
                }
                else
                {
                    var newResult = new DbDriverResult()
                    {
                        RaceId = results.RaceId,
                        DriverId = result.DriverId,
                        TeamId = result.TeamId,
                        Position = result.Position,
                        HadFastestLap = results.FastestLapDriverId == result.DriverId,
                        Status = result.Status
                    };

                    await _dbContext.DriverResults.AddAsync(newResult);
                }
            }

            return await _dbContext.SaveChangesAsync() > 0;
        }

        /// <summary>
        /// Removes stored results of drivers that are no longer part of the submission. Limited to drivers entered
        /// in the series: anyone else can't be selected on the control page, so their absence means nothing.
        /// </summary>
        private async Task RemoveOmittedResults(int raceId, List<int> submittedDriverIds)
        {
            var omittedResults = await _dbContext.DriverResults
                .Where(r => r.RaceId == raceId
                    && !submittedDriverIds.Contains(r.DriverId)
                    && _dbContext.SeriesEntry.Any(e => e.SeriesId == r.Race.SeriesId && e.DriverId == r.DriverId))
                .ToListAsync();

            _dbContext.DriverResults.RemoveRange(omittedResults);
        }
    }
}
