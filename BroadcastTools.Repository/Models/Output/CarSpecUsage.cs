namespace BroadcastTools.Repository.Models.Output;

public class CarSpecUsage : CarSpec
{
    /// <summary>The teams that drive it, the latest first.</summary>
    public List<CarSpecTeam> Teams { get; set; } = [];
}

public record CarSpecTeam(string? Name, string? Series);
