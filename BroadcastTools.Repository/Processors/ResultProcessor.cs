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
    }
}
