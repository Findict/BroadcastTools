using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_1992
{
    /// <summary>A square in the colour of the team with its logo, like the position squares.</summary>
    public partial class F1_1992_TeamLogo
    {
        /// <summary>Without a team this is a black tile with an R, for a reserve driver.</summary>
        [Parameter]
        public Team? Team { get; set; }

        /// <summary>Width and height as CSS.</summary>
        [Parameter]
        public string Size { get; set; } = "2.8rem";
    }
}
