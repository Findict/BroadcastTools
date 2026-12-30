namespace BroadcastTools.Repository.Models.Output;

public class Logo
{
    public int Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>Changes with every new image.</summary>
    public required string Version { get; set; }

    /// <summary>The teams that use this logo, the latest first.</summary>
    public List<LogoTeam> Teams { get; set; } = [];
}

public class LogoTeam
{
    public string? Name { get; set; }

    public string? Series { get; set; }

    public string? Color { get; set; }
}
