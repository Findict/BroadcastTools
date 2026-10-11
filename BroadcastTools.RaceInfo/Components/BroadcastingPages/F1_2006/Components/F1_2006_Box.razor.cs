using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2006.Components;

public partial class F1_2006_Box : ComponentBase
{
    [Parameter]
    public RenderFragment? ChildContent { get; set; }
    
    [Parameter]
    public string Style { get; set; } = string.Empty;

    [Parameter]
    public string Class { get; set; }

    [Parameter]
    public string ContentClass { get; set; }

    [Parameter]
    public string ContentStyle { get; set; }
    
    [Parameter]
    public int? GridRow { get; set; }
    
    [Parameter]
    public int? GridCol { get; set; }
}