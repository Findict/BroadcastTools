using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012
{
    public partial class F1_2012_PressConference
    {
        [Parameter] public string SeriesName { get; set; }
        
        [Parameter] public Race? Race { get; set; }

        [Parameter] public List<SingleDriverViewModel>? Drivers { get; set; }
    }
}
