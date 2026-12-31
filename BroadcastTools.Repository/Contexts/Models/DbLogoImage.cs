using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models;

/// <summary>A column of the same table as <see cref="DbLogo"/>, kept apart so images aren't loaded along with every list of teams.</summary>
[PrimaryKey(nameof(LogoId))]
internal class DbLogoImage
{
    public int LogoId { get; set; }

    /// <summary>A PNG image, or whatever the website has: WebP or JPEG.</summary>
    public required byte[] Data { get; set; }
}
