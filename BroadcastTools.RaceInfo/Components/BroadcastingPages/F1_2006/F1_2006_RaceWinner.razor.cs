using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2006
{
    public partial class F1_2006_RaceWinner
    {
        [Parameter]
        public SingleDriverViewModel? WinningDriver { get; set; }
    }
}
