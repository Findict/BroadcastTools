using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors
{
    public class ResultProcessor : IResultProcessor
    {
        private DriverInfoDbContext _dbContext;
        private IDriverProcessor _driverProcessor;

        public ResultProcessor(DriverInfoDbContext dbContext, IDriverProcessor driverProcessor)
        {
            _dbContext = dbContext;
            _driverProcessor = driverProcessor;
        }

        public async Task<bool> ApplyResults(RaceResults results)
        {
            // An empty submission is far more likely a mistake than a request to wipe the race.
            if (results.DriverResults == null || results.DriverResults.Count == 0) return false;

            // The control page can be open for hours, so what it submits may have been deleted in the meantime.
            if (!await _dbContext.Races.AnyAsync(r => r.Id == results.RaceId)) return false;

            var existingDriverIds = await _dbContext.Drivers.Select(d => d.Id).ToHashSetAsync();
            var existingTeamIds = await _dbContext.Teams.Select(t => (int?)t.Id).ToHashSetAsync();

            await RemoveOmittedResults(results.RaceId, results.DriverResults.Select(r => r.DriverId).ToList());

            var existingResults = await _dbContext.DriverResults
                .Where(r => r.RaceId == results.RaceId)
                .ToDictionaryAsync(r => r.DriverId);

            // The order of the stewards was made for the results as they were.
            if (HasOtherOrder(existingResults, results.DriverResults))
            {
                foreach (var existing in existingResults.Values)
                {
                    existing.FinalPosition = null;
                    existing.IsDisqualified = false;
                }
            }

            foreach (var result in results.DriverResults.Where(r => existingDriverIds.Contains(r.DriverId)))
            {
                var teamId = existingTeamIds.Contains(result.TeamId) ? result.TeamId : null;

                if (existingResults.TryGetValue(result.DriverId, out var existing))
                {
                    existing.TeamId = teamId;
                    existing.Position = result.Position;
                    existing.HadFastestLap = results.FastestLapDriverId == result.DriverId;
                    existing.Status = result.Status;
                }
                else
                {
                    var newResult = new DbDriverResult()
                    {
                        RaceId = results.RaceId,
                        DriverId = result.DriverId,
                        TeamId = teamId,
                        Position = result.Position,
                        HadFastestLap = results.FastestLapDriverId == result.DriverId,
                        Status = result.Status
                    };

                    await _dbContext.DriverResults.AddAsync(newResult);
                }
            }

            await _dbContext.SaveChangesAsync();

            return true;
        }

        private static bool HasOtherOrder(Dictionary<int, DbDriverResult> existing, List<DriverRaceResult> submitted) =>
            existing.Count != submitted.Count
            || submitted.Any(s => !existing.TryGetValue(s.DriverId, out var old) || old.Position != s.Position || old.Status != s.Status);

        public async Task<List<RaceRecord>> GetResults(int? driverId = null, int? raceId = null)
        {
            var results = await _dbContext.DriverResults.AsNoTrackingWithIdentityResolution().AsSplitQuery()
                .Include(r => r.Race).ThenInclude(r => r.ScoringTable).ThenInclude(s => s!.Scorings)
                .Include(r => r.Driver).ThenInclude(d => d.Entries)
                .Include(r => r.Team).ThenInclude(t => t.Logo)
                .Include(r => r.Team).ThenInclude(t => t.CarSpec)
                .Where(r => (driverId == null || r.DriverId == driverId) && (raceId == null || r.RaceId == raceId))
                .OrderBy(r => r.Race.StartTime).ThenBy(r => r.RaceId).ThenBy(r => r.FinalPosition ?? r.Position)
                .ToListAsync();

            return
            [
                .. results.Select(r => new RaceRecord
                {
                    Race = new Race(r.Race),
                    Driver = DriverProcessor.DriverFromDbObject(r.Driver),
                    DriverNumber = r.Driver.Entries.FirstOrDefault(e => e.SeriesId == r.Race.SeriesId)?.DriverNumber,
                    Team = r.Team == null ? null : new Team(r.Team),
                    Result = SeriesProcessor.ResultFromDbObject(r),
                })
            ];
        }

        public Task<int> CountResults(int? driverId = null, int? raceId = null, int? teamId = null, int? seriesId = null) =>
            _dbContext.DriverResults.CountAsync(r =>
                (driverId == null || r.DriverId == driverId)
                && (raceId == null || r.RaceId == raceId)
                && (teamId == null || r.TeamId == teamId)
                && (seriesId == null || r.Race.SeriesId == seriesId));

        /// <summary>
        /// Removes stored results of drivers that are no longer part of the submission. Limited to drivers entered
        /// in the series: anyone else can't be selected on the control page, so their absence means nothing.
        /// </summary>
        private async Task RemoveOmittedResults(int raceId, List<int> submittedDriverIds)
        {
            var omittedResults = await _dbContext.DriverResults
                .Where(r => r.RaceId == raceId
                    && !submittedDriverIds.Contains(r.DriverId)
                    && _dbContext.SeriesEntry.Any(e => e.SeriesId == r.Race.SeriesId && e.DriverId == r.DriverId))
                .ToListAsync();

            _dbContext.DriverResults.RemoveRange(omittedResults);
        }
    }
}
