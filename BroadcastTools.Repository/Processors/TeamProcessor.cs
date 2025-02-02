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
            var dbResult = await _dbContext.Teams.FirstOrDefaultAsync(x => x.Id == id);

            if (dbResult == null) return null;

            return TeamFromDbObject(dbResult);
        }

        public async Task<List<Team>> GetTeams()
        {
            var queryResult = await (from team in _dbContext.Teams
                                     let results = (from res in _dbContext.DriverResults
                                                    join race in _dbContext.Races on res.RaceId equals race.Id
                                                    join scoring in _dbContext.Scoring on race.ScoringTable equals scoring.Table into scorings
                                                    where res.TeamId == team.Id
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
                                         Team = team,
                                         Results = results
                                     }).ToListAsync();

            var teams = new List<Team>();

            foreach (var queryItem in queryResult)
            {
                var item = TeamFromDbObject(queryItem.Team);

                item.Points = queryItem.Results.Sum(r =>
                    r.ScoringTable.FirstOrDefault(s => r.Position == s.Position)?.Points ?? 0) +
                    queryItem.Results.Sum(r => r.HadFastestLap ? (r.ScoringTable.FirstOrDefault(s => s.Position == 0)?.Points ?? 0) : 0);

                teams.Add(item);
            }

            foreach (var team in teams)
            {
                team.Position = 1 + teams.Count(x => team.Points < x.Points);
            }

            return teams;
        }

        public async Task<bool> AddTeam(CreateTeamModel model)
        {
            var newTeam = new DbTeam
            {
                Name = model.Name,
                ShortName = model.ShortName,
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

        internal static Team TeamFromDbObject(DbTeam dbResult) => new Team
        {
            Id = dbResult.Id,
            Name = dbResult.Name,
            ShortName = dbResult.ShortName,
            Color = dbResult.Color,
            FlagCode = dbResult.FlagCode,
        };
    }
}
