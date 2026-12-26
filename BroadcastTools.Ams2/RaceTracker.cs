namespace BroadcastTools.Ams2;

/// <summary>
/// Remembers everyone who took part in a race. The game forgets about drivers as soon as they leave, and moves
/// everyone behind them up a place, also when they had already finished.
/// </summary>
internal class RaceTracker
{
    /// <summary>Drivers briefly disappear when the game rearranges the slots.</summary>
    public static readonly TimeSpan LeaveDelay = TimeSpan.FromSeconds(10);

    private class Entry
    {
        public required LiveDriver Driver { get; set; }
        public RaceState State { get; set; }
        public DateTime? MissingSince { get; set; }
        public DateTime? OutSince { get; set; }

        /// <summary>Finished, or left when the winner was already in. Leaving after that is not a DNF.</summary>
        public bool IsClassified { get; set; }
    }

    private readonly Dictionary<string, Entry> _entries = [];

    /// <summary>Everyone who isn't out, in order. Used to keep the place of drivers who left.</summary>
    private List<Entry> _order = [];

    public bool HasStarted { get; private set; }

    public int LeaderLap => _entries.Values.Select(e => e.Driver.Lap).DefaultIfEmpty(0).Max();

    public bool IsLeaderFinished => _entries.Values.Any(e => e.State == RaceState.Finished);

    public bool IsRunning => _entries.Values.Any(e => e.MissingSince == null && e.State is RaceState.NotStarted or RaceState.Racing);

    /// <summary>Whether these cars are at the start of another race than this one.</summary>
    public bool IsOtherRace(IReadOnlyCollection<(LiveDriver Driver, RaceState State)> present) =>
        HasStarted && (present.All(p => p.State == RaceState.NotStarted) || (LeaderLap > 1 && present.All(p => p.Driver.Lap <= 1)));

    public void Update(IReadOnlyCollection<(LiveDriver Driver, RaceState State)> present, DateTime now)
    {
        // Someone who leaves before the start has not raced.
        if (!HasStarted) _entries.Clear();
        HasStarted |= present.Any(p => p.State is not (RaceState.NotStarted or RaceState.Invalid));

        foreach (var (driver, state) in present)
        {
            if (!_entries.TryGetValue(driver.Name, out var entry))
            {
                // The best lap so far can be of another session.
                _entries[driver.Name] = entry = new Entry { Driver = driver with { BestLap = null } };
            }

            entry.Driver = driver with { BestLap = entry.Driver.BestLap };
            entry.State = state;
            entry.MissingSince = null;
        }

        var names = present.Select(p => p.Driver.Name).ToHashSet();

        foreach (var entry in _entries.Values)
        {
            if (!names.Contains(entry.Driver.Name)) entry.MissingSince ??= now;
            if (entry.MissingSince == null) entry.IsClassified = entry.State == RaceState.Finished;
            else if (entry.MissingSince == now) entry.IsClassified |= IsLeaderFinished;

            var isOut = entry.State is RaceState.Disqualified or RaceState.Retired or RaceState.DidNotFinish
                || (entry.MissingSince <= now - LeaveDelay && !entry.IsClassified);

            entry.OutSince = isOut ? entry.OutSince ?? entry.MissingSince ?? now : null;
        }

        UpdateOrder();
    }

    public void SetBestLap(string name, float time)
    {
        // Right after the start these are still the times of the previous session.
        if (!_entries.TryGetValue(name, out var entry) || entry.Driver.Lap < 2) return;

        if (entry.Driver.BestLap == null || time < entry.Driver.BestLap) entry.Driver = entry.Driver with { BestLap = time };
    }

    public List<LiveDriver> GetStandings()
    {
        var driversOut = _entries.Values
            .Where(e => e.OutSince != null)
            .OrderByDescending(e => e.Driver.Lap)
            .ThenByDescending(e => e.OutSince);

        return _order.Concat(driversOut)
            .Select((e, i) => e.Driver with { Position = i + 1, IsDnf = e.OutSince != null })
            .ToList();
    }

    private void UpdateOrder()
    {
        var previous = _order.Where(e => e.OutSince == null && _entries.ContainsValue(e)).ToList();
        var order = _entries.Values
            .Where(e => e.OutSince == null && e.MissingSince == null)
            .OrderBy(e => e.Driver.Position)
            .ToList();

        // Whoever left keeps the place they had. From front to back, so each one counts for the next.
        foreach (var (place, entry) in previous.Index())
        {
            if (entry.MissingSince != null) order.Insert(Math.Min(place, order.Count), entry);
        }

        _order = order;
    }
}
