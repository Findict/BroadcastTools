using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992
{
    public partial class F1_1992_RaceCalendar
    {
        [Parameter]
        public List<Race>? Races { get; set; }

        [Parameter]
        public int? CurrentRaceId { get; set; }

        [Parameter]
        public string SeriesName { get; set; }

        public F1_1992_RaceCalendar()
        {
        }
    }
}
