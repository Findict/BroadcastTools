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
            var dbResult = await _dbContext.Drivers.AsNoTracking().Include(d => d.GameNames).FirstOrDefaultAsync(x => x.Id == id);

            if (dbResult == null) return null;

            return DriverFromDbObject(dbResult);
        }

        public async Task<List<Driver>> GetDrivers()
        {
            var dbResult = await _dbContext.Drivers.AsNoTracking().Include(d => d.GameNames).ToListAsync();
            
            return dbResult.Select(DriverFromDbObject).OrderBy(d => d.Name).ToList();
        }

        public async Task<List<DriverOverview>> GetDriverOverviews()
        {
            var drivers = await _dbContext.Drivers.AsNoTracking().Select(d => new DriverOverview
            {
                Id = d.Id,
                Name = d.Name,
                FlagCode = d.FlagCode,
                GameNames = d.GameNames.OrderBy(n => n.Id).Select(n => n.Name).ToList(),
                Nickname = d.Nickname,
                Races = d.Results.Count,
                Seasons = d.Results.Select(r => r.Race.SeriesId).Distinct().Count(),
                Wins = d.Results.Count(r => !r.IsDisqualified && (r.FinalPosition ?? r.Position) == 1),
                Podiums = d.Results.Count(r => !r.IsDisqualified && (r.FinalPosition ?? r.Position) >= 1 && (r.FinalPosition ?? r.Position) <= 3),
                FastestLaps = d.Results.Count(r => r.HadFastestLap),
                LastRace = d.Results.Max(r => r.Race.StartTime),
            }).ToListAsync();

            var entries = await _dbContext.SeriesEntry.AsNoTracking()
                .Include(e => e.Series).ThenInclude(s => s.Races)
                .Include(e => e.Team).ThenInclude(t => t!.Logo)
                .AsSplitQuery()
                .ToListAsync();
            var series = entries
                .OrderByDescending(e => e.Series.Races.Max(r => r.StartTime) ?? DateTime.MaxValue)
                .ToLookup(e => e.DriverId, e => new DriverSeries(e.SeriesId, e.Series.ShortName ?? e.Series.Title ?? "", e.DriverNumber, e.Team == null ? null : new Team(e.Team)));

            foreach (var driver in drivers) driver.Series = [.. series[driver.Id]];

            return [.. drivers.OrderBy(d => d.Name, StringComparer.CurrentCultureIgnoreCase)];
        }

        public async Task<List<int>> GetSeriesIds(int driverId) => await _dbContext.Series
            .Where(s => s.Entries.Any(e => e.DriverId == driverId) || _dbContext.DriverResults.Any(r => r.DriverId == driverId && r.Race.SeriesId == s.Id))
            .OrderByDescending(s => s.Races.Max(r => r.StartTime) ?? DateTime.MaxValue)
            .Select(s => s.Id)
            .ToListAsync();

        public async Task<bool> AddDriver(CreateDriverModel model)
        {
            var newDriver = new DbDriver
            { 
                Name = model.Name,
                FlagCode = model.FlagCode,
                Nickname = Clean(model.Nickname),
            };

            // Saved together, so there is never a new driver who didn't make it into the series.
            if (model.SeriesId == null)
            {
                newDriver.DriverNumber = model.DriverNumber;
            }
            else
            {
                newDriver.Entries = [new DbSeriesEntry { SeriesId = model.SeriesId.Value, TeamId = model.TeamId, DriverNumber = model.DriverNumber }];
            }

            await _dbContext.Drivers.AddAsync(newDriver);
            await LinkGameNames(newDriver, model.GameNames);

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        public async Task<bool> UpdateDriver(EditDriverModel model)
        {
            var existing = await _dbContext.Drivers.FindAsync(model.Id) ?? throw new InvalidEditModelException($"Driver with id {model.Id} was not found.");
            
            if (model.Name != null) existing.Name = model.Name;
            if (model.FlagCode != null) existing.FlagCode = model.FlagCode == string.Empty ? null : model.FlagCode;

            if (model.Nickname != null) existing.Nickname = Clean(model.Nickname);

            if (model.GameNames != null)
            {
                await _dbContext.Entry(existing).Collection(d => d.GameNames).LoadAsync();

                var removed = existing.GameNames.Where(n => !Clean(model.GameNames).Contains(n.Name, StringComparer.OrdinalIgnoreCase));

                _dbContext.DriverGameNames.RemoveRange([.. removed]);
                await LinkGameNames(existing, model.GameNames);
            }

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        public async Task LinkGameName(int driverId, string gameName)
        {
            var driver = await _dbContext.Drivers.FindAsync(driverId) ?? throw new InvalidEditModelException($"Driver with id {driverId} was not found.");

            await LinkGameNames(driver, [gameName]);

            await _dbContext.SaveChangesAsync();
        }

        public async Task DeleteDriver(int id)
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            await _dbContext.DriverResults.Where(r => r.DriverId == id).ExecuteDeleteAsync();
            await _dbContext.SeriesEntry.Where(e => e.DriverId == id).ExecuteDeleteAsync();
            await _dbContext.DriverGameNames.Where(n => n.DriverId == id).ExecuteDeleteAsync();
            await _dbContext.Drivers.Where(d => d.Id == id).ExecuteDeleteAsync();

            await transaction.CommitAsync();
        }

        internal static Driver DriverFromDbObject(DbDriver dbResult) => new Driver
        {
            Id = dbResult.Id,
            Name = dbResult.Name,
            FlagCode = dbResult.FlagCode,
            GameNames = [.. dbResult.GameNames.OrderBy(n => n.Id).Select(n => n.Name)],
            Nickname = dbResult.Nickname,
        };

        private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

        private static List<string> Clean(IEnumerable<string> gameNames) =>
            [.. gameNames.Select(n => Clean(n)).OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase)];

        /// <summary>
        /// Adds names in the game to those a driver already has. A name belongs to one driver, so whoever had it before
        /// loses it. Saved together with the change that needs it.
        /// </summary>
        private async Task LinkGameNames(DbDriver driver, IEnumerable<string> gameNames)
        {
            foreach (var gameName in Clean(gameNames))
            {
                var link = await _dbContext.DriverGameNames.FirstOrDefaultAsync(n => n.Name == gameName);

                if (link == null)
                {
                    _dbContext.DriverGameNames.Add(new DbDriverGameName { Driver = driver, Name = gameName });
                }
                else
                {
                    link.Driver = driver;
                    link.Name = gameName;
                }
            }
        }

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
