using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.BroadcastingPages.F1_2012
{
    /// <summary>A slanted tile in the colour of the team with its logo, at the start of a team bar.</summary>
    public partial class F1_2012_TeamLogo
    {
        /// <summary>Without a team this is a black tile with an R, for a reserve driver.</summary>
        [Parameter]
        public Team? Team { get; set; }
    }
}
