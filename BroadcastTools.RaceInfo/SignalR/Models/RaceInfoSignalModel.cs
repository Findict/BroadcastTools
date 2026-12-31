using BroadcastTools.RaceInfo.Constants;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.SignalR.Models
{
    public class RaceInfoSignalModel
    {
        public string? SeriesName { get; set; }

        public string? SeriesLogoUrl { get; set; }
        
        public List<SingleDriverViewModel> Drivers { get; set; } = [];

        public List<Team> Teams{ get; set; } = [];

        public List<Race> Races { get; set; } = [];

        public List<DriverResults> Results { get; set; } = [];

        public int? ActiveDriverId { get; set; }

        /// <summary>Only with the info card of a driver.</summary>
        public DriverCardViewModel? DriverCard { get; set; }

        public int? FastestLapDriverId { get; set; }

        public Race? Race { get; set; }

        public required BroadcastPopupItem PopUpType { get; set; }

        /// <summary>
        /// The graphic is on air already, so this is about its next page or about hiding it. A display that doesn't
        /// show it, for example because it was opened later, has to leave it off.
        /// </summary>
        public bool OnlyWhereOnAir { get; set; }
    }
}
