using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992
{
    public partial class F1_1992_RaceResults
    {
        [Parameter]
        public PagedBroadcastAnimationItemViewModel? RaceResultsElement { get; set; }

        [Parameter]
        public List<SingleDriverViewModel>? Drivers { get; set; }

        [Parameter]
        public Race? Race { get; set; }

        [Parameter]
        public int? FastestLapDriverId { get; set; }

        public F1_1992_RaceResults()
        {
        }
    }
}
