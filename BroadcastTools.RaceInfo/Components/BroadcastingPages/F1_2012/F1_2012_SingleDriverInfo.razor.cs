using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012
{
    public partial class F1_2012_SingleDriverInfo
    {
        [Parameter]
        public SingleDriverViewModel? ActiveDriver { get; set; }
    }
}
