using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;


namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992
{
    public partial class DriverScoringTable
    {
        [Parameter]
        public List<Race>? Races { get; set; }

        [Parameter]
        public List<SerieDriver>? Drivers { get; set; }

        [Parameter]
        public List<DriverResults>? DriverResults { get; set; }

        [Parameter]
        public PagedBroadcastAnimationItemViewModel? ComponentElement { get; set; }

        public DriverScoringTable()
        {
        }
    }
}
