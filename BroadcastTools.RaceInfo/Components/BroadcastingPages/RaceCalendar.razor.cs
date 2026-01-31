using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages
{
    public partial class RaceCalendar
    {
        [Parameter]
        public List<Race>? Races { get; set; }

        [Parameter]
        public int? CurrentRaceId { get; set; }

        [Parameter]
        public string SeriesName { get; set; }

        public RaceCalendar()
        {
        }
    }
}
