using System.Security.Cryptography;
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
            var dbResult = await _dbContext.Teams.AsNoTracking()
                .Include(t => t.CarSpec)
                .FirstOrDefaultAsync(x => x.Id == id);

            if (dbResult == null) return null;

            return new Team(dbResult);
        }

        public async Task<List<Team>> GetTeams()
        {
            var dbResult = await _dbContext.Teams.AsNoTracking()
                .Include(t => t.CarSpec)
                .ToListAsync();
            
            return dbResult.Select(r => new Team(r)).ToList();
        }
        
        public async Task<List<Team>> GetSeriesTeams(int seriesId)
        {
            var dbResult = await _dbContext.Teams.AsNoTracking().Where(t => t.SeriesId == seriesId).ToListAsync();
            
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

        public async Task<byte[]?> GetLogo(int teamId) =>
            await _dbContext.TeamLogos.Where(l => l.TeamId == teamId).Select(l => l.Image).FirstOrDefaultAsync();

        public async Task SetLogo(int teamId, byte[]? image)
        {
            var team = await _dbContext.Teams.FindAsync(teamId) ?? throw new InvalidEditModelException($"Team with id {teamId} was not found.");
            var logo = await _dbContext.TeamLogos.FindAsync(teamId);

            if (image == null)
            {
                if (logo != null) _dbContext.TeamLogos.Remove(logo);
            }
            else if (logo != null)
            {
                logo.Image = image;
            }
            else
            {
                _dbContext.TeamLogos.Add(new DbTeamLogo { TeamId = teamId, Image = image });
            }

            team.LogoVersion = image == null ? null : Convert.ToHexString(SHA256.HashData(image))[..12];

            await _dbContext.SaveChangesAsync();
        }

        public async Task DeleteTeam(int teamId)
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            await _dbContext.SeriesEntry.Where(e => e.TeamId == teamId).ExecuteUpdateAsync(e => e.SetProperty(x => x.TeamId, (int?)null));
            await _dbContext.DriverResults.Where(r => r.TeamId == teamId).ExecuteUpdateAsync(r => r.SetProperty(x => x.TeamId, (int?)null));
            await _dbContext.TeamLogos.Where(l => l.TeamId == teamId).ExecuteDeleteAsync();
            await _dbContext.Teams.Where(t => t.Id == teamId).ExecuteDeleteAsync();

            await transaction.CommitAsync();
        }
    }
}
