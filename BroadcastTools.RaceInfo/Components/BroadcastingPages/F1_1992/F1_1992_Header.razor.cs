using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992;

/// <summary>The two title lines at the top of a graphic, with the logo on the right.</summary>
public partial class F1_1992_Header
{
    [Parameter] public string? Title { get; set; }

    [Parameter] public string? Subtitle { get; set; }

    [Parameter] public bool ShowLogo { get; set; } = true;

    /// <summary>Space below the header as CSS.</summary>
    [Parameter] public string MarginBottom { get; set; } = "1rem";
}
