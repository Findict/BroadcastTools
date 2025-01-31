using BroadcastTools.Repository.Processors.Interfaces;

namespace BroadcastTools.Repository.Models.Create
{
    public class RaceResults
    {
        public int RaceId { get; set; }
        
        public int FastestLapDriverId { get; set; }

        public List<DriverRaceResult>? DriverResults { get; set; }
    }
}