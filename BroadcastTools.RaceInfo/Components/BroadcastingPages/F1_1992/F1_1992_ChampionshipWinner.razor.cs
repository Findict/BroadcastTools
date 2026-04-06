using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992
{
    public partial class F1_1992_ChampionshipWinner
    {
        [Parameter]
        public SingleDriverViewModel? WinningDriver { get; set; }
        
        [Parameter]
        public string? SeriesName { get; set; }
    }
}
