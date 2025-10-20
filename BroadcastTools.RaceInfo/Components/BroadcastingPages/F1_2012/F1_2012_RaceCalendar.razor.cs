using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012
{
    public partial class F1_2012_RaceCalendar
    {
        [Parameter]
        public string? SeriesName { get; set; }
        
        [Parameter]
        public List<Race>? Races { get; set; }

        [Parameter]
        public int? CurrentRaceId { get; set; }
    }
}
