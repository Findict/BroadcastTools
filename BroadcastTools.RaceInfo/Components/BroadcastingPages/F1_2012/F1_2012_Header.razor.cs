using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012;

/// <summary>The two title lines at the top of a graphic, with the logo on the right.</summary>
public partial class F1_2012_Header
{
    [Parameter] public string? Title { get; set; }

    [Parameter] public string? Subtitle { get; set; }

    [Parameter] public bool ShowLogo { get; set; } = true;

    /// <summary>Space on the left as CSS. The slanted title sticks out there; this lines it up with the rows.</summary>
    [Parameter] public string Indent { get; set; } = "1rem";
}
