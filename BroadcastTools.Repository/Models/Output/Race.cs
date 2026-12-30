
using BroadcastTools.Repository.Contexts.Models;

namespace BroadcastTools.Repository.Models.Output
{
    public class Race
    {
        public Race() { }

        internal Race(DbRace race)
        {
            Id = race.Id;
            SeriesId = race.SeriesId;
            Title = race.Title;
            RoundNumber = race.RoundNumber;
            Laps = race.Laps;
            FlagCode = race.FlagCode;
            StartTime = race.StartTime;
            ScoringTable = race.ScoringTableId == null ? null : new ScoringTable()
            {
                Id = race.ScoringTableId.Value,
                Name = race.ScoringTable?.Name,
                FastestLapPoints = race.ScoringTable?.FastestLapPoints ?? 0,
                Table = race.ScoringTable?.Scorings?.Select(s => new PositionPoints()
                {
                    Points = s.Points,
                    Position = s.Position,
                }).ToList(),
            };
        }
        
        public int Id { get; set; }

        public int? SeriesId { get; set; }

        public int? RoundNumber { get; set; }

        public string Title { get; set; }

        public int? Laps { get; set; }

        public string? FlagCode { get; set; }

        public ScoringTable? ScoringTable { get; set; }

        public DateTime? StartTime { get; set; }
    }
}