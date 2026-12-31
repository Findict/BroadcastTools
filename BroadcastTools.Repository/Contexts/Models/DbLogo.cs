using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models;

/// <summary>A logo that any number of teams and series can use.</summary>
[PrimaryKey(nameof(Id))]
[Index(nameof(Version), IsUnique = true)]
internal class DbLogo
{
    public int Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>Follows from the image, so it changes with every new image and is the same for identical ones.</summary>
    public required string Version { get; set; }

    /// <summary>Only loaded when asked for.</summary>
    public DbLogoImage? Image { get; set; }

    public List<DbTeam>? Teams { get; set; }

    public List<DbSeries>? Series { get; set; }
}
