namespace BroadcastTools.Repository.Models.Output;

public class Serie
{
    public int Id { get; set; }

    public string? Title { get; set; }

    public string? ShortName { get; set; }

    public DateTime? FirstRace { get; set; }

    public DateTime? LastRace { get; set; }

    /// <summary>Whether it has started, and still has a race to go.</summary>
    public bool IsActive => IsActiveBetween(FirstRace, LastRace);

    /// <summary>Until the day after the last race, so it stays active while that is being raced.</summary>
    public static bool IsActiveBetween(DateTime? firstRace, DateTime? lastRace) =>
        firstRace <= DateTime.Now && lastRace > DateTime.Now.AddDays(-1);
}