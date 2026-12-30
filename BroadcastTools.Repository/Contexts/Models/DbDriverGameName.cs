namespace BroadcastTools.Repository.Contexts.Models;

/// <summary>A name in the game that a driver uses. Each name belongs to one driver.</summary>
internal class DbDriverGameName
{
    public int Id { get; set; }

    public int DriverId { get; set; }

    public DbDriver Driver { get; set; } = null!;

    public string Name { get; set; } = null!;
}
