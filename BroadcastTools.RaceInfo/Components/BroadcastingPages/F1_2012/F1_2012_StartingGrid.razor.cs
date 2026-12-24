using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012
{
    public partial class F1_2012_StartingGrid
    {
        [Parameter]
        public BroadcastPageViewModel? ViewModel { get; set; }

        private int PageSize => ViewModel?.StartingGridElement.MaxPageSize ?? 1;
    }
}
