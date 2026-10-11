using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2006.Components;

public partial class F1_2006_TeamLogoBox : ComponentBase
{
    [Parameter]
    public RenderFragment? ChildContent { get; set; }
    
    [Parameter]
    public Team? Team { get; set; }
    
    [Parameter]
    public int? GridRow { get; set; }
    
    [Parameter]
    public int? GridCol { get; set; }
}