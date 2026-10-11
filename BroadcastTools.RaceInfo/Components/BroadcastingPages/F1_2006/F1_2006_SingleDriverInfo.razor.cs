using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2006
{
    public partial class F1_2006_SingleDriverInfo
    {
        [Parameter]
        public SingleDriverViewModel? ActiveDriver { get; set; }
    }
}
