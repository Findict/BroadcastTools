using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;


namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992
{
    public partial class DriverStandings
    {
        [Parameter]
        public Race? Race { get; set; }

        [Parameter]
        public List<SingleDriverViewModel>? Drivers { get; set; }

        [Parameter]
        public PagedBroadcastAnimationItemViewModel? StandingsElement { get; set; }

        public DriverStandings()
        {
        }
    }
}
