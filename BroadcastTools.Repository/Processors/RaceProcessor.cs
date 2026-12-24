using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors
{
    public class RaceProcessor(DriverInfoDbContext dbContext) : IRaceProcessor
    {
        public async Task<List<Race>> GetRaces()
        {
            var dbResult = await dbContext.Races.AsNoTracking()
                .Include(d => d.ScoringTable).ThenInclude(s => s.Scorings)
                .ToListAsync();
            
            return dbResult.Select(r => new Race(r)).ToList();
        }

        public async Task<Race?> GetRace(int raceId)
        {
            var dbResult = await dbContext.Races.AsNoTracking().Include(d => d.ScoringTable).FirstOrDefaultAsync(r => r.Id == raceId);
            
            return dbResult == null ? null : new Race(dbResult);
        }
    }
}
