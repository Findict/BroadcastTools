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
            var queryResult = await (from driver in _dbContext.Drivers
                join t in _dbContext.Teams on driver.TeamId equals t.Id into team
                let results = (from res in _dbContext.DriverResults
                                join race in _dbContext.Races on res.RaceId equals race.Id
                                join scoring in _dbContext.Scoring on race.ScoringTable equals scoring.Table into scorings
                                where res.DriverId == driver.Id
                                select new 
                                { 
                                    res.RaceId,
                                    res.Position,
                                    res.Status,
                                    res.HadFastestLap,
                                    ScoringTable = scorings,
                                }).ToList()
                               
                select new
                {
                    Driver = driver,
                    Team = team.FirstOrDefault(),
                    Results = results
                }).ToListAsync();

            var drivers = new List<Driver>();

            foreach (var item in queryResult)
            {
                var nextDriver = DriverFromDbObject(item.Driver);
                nextDriver.Team = item.Team == null ? null : TeamProcessor.TeamFromDbObject(item.Team);
                nextDriver.Points = item.Results.Sum(r => 
                    r.ScoringTable.FirstOrDefault(s => r.Position == s.Position)?.Points ?? 0) + 
                    item.Results.Sum(r => r.HadFastestLap ? (r.ScoringTable.FirstOrDefault(s => s.Position == 0)?.Points ?? 0) : 0);
                nextDriver.CountbackString = GetCountbackString(item.Results.Where(r => !string.Equals(r.Status, "dnf", StringComparison.OrdinalIgnoreCase)).Select(r => r.Position));
                nextDriver.RacesDone = item.Results.Count();

                drivers.Add(nextDriver);
            }

            foreach (var driver in drivers)
            {
                driver.Position = 1 + drivers.Count(x => driver.Points < x.Points || (driver.Points == x.Points && driver.CountbackString.CompareTo(x.CountbackString) > 0));
            }

            return drivers.OrderBy(d => d.Position).ThenBy(d => d.DriverNumber).ToList();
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
