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
    public class TeamProcessor : ITeamProcessor
    {
        private DriverInfoDbContext _dbContext;

        public TeamProcessor(DriverInfoDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<Team?> GetTeam(int id)
        {
            var dbResult = await _dbContext.Teams
                .Include(t => t.CarSpec)
                .FirstOrDefaultAsync(x => x.Id == id);

            if (dbResult == null) return null;

            return new Team(dbResult);
        }

        public async Task<List<Team>> GetTeams()
        {
            var dbResult = await _dbContext.Teams
                .Include(t => t.CarSpec)
                .ToListAsync();
            
            return dbResult.Select(r => new Team(r)).ToList();
        }
        
        public async Task<List<Team>> GetSeriesTeams(int seriesId)
        {
            var dbResult = await _dbContext.Teams.Where(t => t.SeriesId == seriesId).ToListAsync();
            
            return dbResult.Select(r => new Team(r)).ToList();
        }

        public async Task<bool> AddTeam(CreateTeamModel model)
        {
            var newTeam = new DbTeam
            {
                Name = model.Name,
                Color = model.Color,
                FlagCode = model.FlagCode,
            };

            _dbContext.Teams.Add(newTeam);

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }

        public async Task<bool> UpdateTeam(EditTeamModel model)
        {
            var existing = await _dbContext.Teams.FindAsync(model.Id) ?? throw new InvalidEditModelException($"Team with id {model.Id} was not found.");
            
            if (model.Name != null) existing.Name = model.Name;
            if (model.FlagCode != null) existing.FlagCode = model.FlagCode;
            if (model.Color != null) existing.Color = model.Color;

            var changes = await _dbContext.SaveChangesAsync();

            return changes > 0;
        }
    }
}
