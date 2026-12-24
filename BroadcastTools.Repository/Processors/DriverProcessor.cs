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
            var dbResult = await _dbContext.Drivers.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);

            if (dbResult == null) return null;

            return DriverFromDbObject(dbResult);
        }

        public async Task<List<Driver>> GetDrivers()
        {
            var dbResult = await _dbContext.Drivers.AsNoTracking().ToListAsync();
            
            return dbResult.Select(d => new Driver()
            {
                Id = d.Id,
                Name = d.Name,
                FlagCode = d.FlagCode,
            }).OrderBy(d => d.Name).ToList();
        }

        public async Task<bool> AddDriver(CreateDriverModel model)
        {
            var newDriver = new DbDriver
            { 
                Name = model.Name,
                DriverNumber = model.DriverNumber,
                FlagCode = model.FlagCode,
            };

            await _dbContext.Drivers.AddAsync(newDriver);

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        public async Task<bool> UpdateDriver(EditDriverModel model)
        {
            var existing = await _dbContext.Drivers.FindAsync(model.Id) ?? throw new InvalidEditModelException($"Driver with id {model.Id} was not found.");
            
            if (model.Name != null) existing.Name = model.Name;
            if (model.FlagCode != null) existing.FlagCode = model.FlagCode;

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        public async Task DeleteDriver(int id)
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            await _dbContext.DriverResults.Where(r => r.DriverId == id).ExecuteDeleteAsync();
            await _dbContext.SeriesEntry.Where(e => e.DriverId == id).ExecuteDeleteAsync();
            await _dbContext.Drivers.Where(d => d.Id == id).ExecuteDeleteAsync();

            await transaction.CommitAsync();
        }

        private static Driver DriverFromDbObject(DbDriver dbResult) => new Driver
        {
            Id = dbResult.Id,
            Name = dbResult.Name,
            FlagCode = dbResult.FlagCode,
        };

        private string GetCountbackString(IEnumerable<int> positionsRecord)
        {
            string result = string.Empty;

            for (int i = 1; i <= 39; i++)
            {
                result += (char)(90 - positionsRecord.Count(p => p == i));
            }

            result += (char)(90 - positionsRecord.Count(p => p == -1));

            return result;
        }
    }
}
