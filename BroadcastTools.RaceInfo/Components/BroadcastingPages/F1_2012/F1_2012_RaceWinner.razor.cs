using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012
{
    public partial class F1_2012_RaceWinner
    {
        [Parameter]
        public SingleDriverViewModel? WinningDriver { get; set; }
    }
}
