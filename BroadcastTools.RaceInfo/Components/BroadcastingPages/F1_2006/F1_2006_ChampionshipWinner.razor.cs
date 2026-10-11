using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2006
{
    public partial class F1_2006_ChampionshipWinner
    {
        [Parameter]
        public SingleDriverViewModel? WinningDriver { get; set; }
        
        [Parameter]
        public string? SeriesName { get; set; }
    }
}
