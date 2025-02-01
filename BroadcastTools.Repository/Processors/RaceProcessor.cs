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

        public async Task<List<Race>> GetRaces()
        {
            return await (from race in _dbContext.Races
                         join scoring in _dbContext.Scoring on race.ScoringTable equals scoring.Table into scorings
                         select new Race()
                         {
                             Id = race.Id,
                             RoundNumber = race.RoundNumber,
                             Title = race.Title,
                             Laps = race.Laps,
                             FlagCode = race.FlagCode,
                             Scoring = scorings.Select(s => new PositionPoints
                             {
                                 Position = s.Position,
                                 Points = s.Points
                             }).ToList()
                         }).ToListAsync();
        }
    }
}
