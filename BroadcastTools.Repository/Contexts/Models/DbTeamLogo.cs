using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models;

/// <summary>Kept apart from <see cref="DbTeam"/>, so images aren't loaded along with every list of teams.</summary>
[PrimaryKey(nameof(TeamId))]
internal class DbTeamLogo
{
    public int TeamId { get; set; }

    /// <summary>A PNG image.</summary>
    public required byte[] Image { get; set; }
}
