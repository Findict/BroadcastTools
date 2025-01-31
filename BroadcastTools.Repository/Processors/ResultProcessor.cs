using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Exceptions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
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

        public async Task<List<Driver>> ApplyResults(RaceResults results)
        {
            foreach (var item in results.DriverResults)
            {
                var newResult = new DbDriverResult()
                {
                    DriverId = item.DriverId,
                    TeamId = item.TeamId,
                    Position = item.Position,
                    HadFastestLap = results.FastestLapDriverId == item.DriverId,
                    RaceId = results.RaceId,
                    Status = item.Status
                };

                await _dbContext.DriverResults.AddAsync(newResult);
            }

            await _dbContext.SaveChangesAsync();

            return await _driverProcessor.GetDrivers();
        }
    }
}
