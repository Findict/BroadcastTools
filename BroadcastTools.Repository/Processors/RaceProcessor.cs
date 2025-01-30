using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors
{
    public class RaceProcessor : IRaceProcessor
    {
        private DriverInfoDbContext _dbContext;

        public RaceProcessor(DriverInfoDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<RaceInfo>> GetRaces()
        {
            return await _dbContext.Races.Select(x => RaceInfoFromDbRace(x)).ToListAsync();
        }

        private RaceInfo RaceInfoFromDbRace(DbRace race)
        {
            return new RaceInfo()
            {
                Id = race.Id,
                RoundNumber = race.RoundNumber,
                Title = race.Title,
                Laps = race.Laps
            };
        }
    }
}
