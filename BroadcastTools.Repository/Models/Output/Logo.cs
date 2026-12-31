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

    /// <summary>The short names of the series that use this logo.</summary>
    public List<string?> Series { get; set; } = [];

    public bool IsUsed => Teams.Count > 0 || Series.Count > 0;

    /// <summary>A colour this logo looks good on, as a team uses it.</summary>
    public string? LatestColor => Teams.Select(t => t.Color).FirstOrDefault(c => !string.IsNullOrEmpty(c));
}

public class LogoTeam
{
    public string? Name { get; set; }

    public string? Series { get; set; }

    public string? Color { get; set; }
}
