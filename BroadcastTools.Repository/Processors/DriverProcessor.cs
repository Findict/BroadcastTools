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
    public class DriverProcessor : IDriverProcessor
    {
        private DriverInfoDbContext _dbContext;

        public DriverProcessor(DriverInfoDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<Driver?> GetDriver(int id)
        {
            var dbResult = await _dbContext.Drivers.FirstOrDefaultAsync(x => x.Id == id);

            if (dbResult == null) return null;

            return DriverFromDbObject(dbResult);
        }

        public async Task<List<Driver>> GetDrivers()
        {
            return await _dbContext.Drivers.Include(d => d.Team).Select(x => DriverFromDbObject(x)).ToListAsync();
        }

        public async Task<bool> AddDriver(CreateDriverModel model)
        {
            var newDriver = new DbDriver
            { 
                Name = model.Name,
                DriverNumber = model.DriverNumber,
                FlagCode = model.FlagCode,
                TeamId = model.TeamId,
            };

            _dbContext.Drivers.Add(newDriver);

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        public async Task<bool> UpdateDriver(EditDriverModel model)
        {
            var existing = await _dbContext.Drivers.FindAsync(model.Id) ?? throw new InvalidEditModelException($"Driver with id {model.Id} was not found.");
            
            if (model.Name != null) existing.Name = model.Name;
            if (model.DriverNumber != null) existing.DriverNumber = model.DriverNumber;
            if (model.FlagCode != null) existing.FlagCode = model.FlagCode;
            if (model.TeamId != null) existing.TeamId = model.TeamId;

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        private static Driver DriverFromDbObject(DbDriver dbResult) => new Driver
        {
            Id = dbResult.Id,
            Name = dbResult.Name,
            DriverNumber = dbResult.DriverNumber,
            FlagCode = dbResult.FlagCode,
            Team = dbResult.Team == null ? null : TeamProcessor.TeamFromDbObject(dbResult.Team),
        };
    }
}
