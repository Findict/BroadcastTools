namespace BroadcastTools.Ams2;

/// <summary>Remembers the pit stops and tyres of every car. The game only tells where a car is right now.</summary>
internal class PitTracker
{
    private class Entry
    {
        public PitMode Mode { get; set; }

        /// <summary>The lap on which the current tyres went on the track. Null when that was before we started following.</summary>
        public int? StintStart { get; set; }

        /// <summary>On the way out after standing still, unlike someone who only drives through the pits.</summary>
        public bool IsLeaving { get; set; }

        public int Lap { get; set; }
        public int Stops { get; set; }
        public bool IsFinished { get; set; }

        /// <summary>What the game calls the tyres.</summary>
        public string? TyreName { get; set; }

        /// <summary>Chosen for this driver by hand.</summary>
        public TyreCompound? ChosenTyre { get; set; }
    }

    private readonly Dictionary<string, Entry> _entries = [];

    public void Clear() => _entries.Clear();

    public void Update(string name, SlotTiming car)
    {
        if (!_entries.TryGetValue(name, out var entry))
        {
            _entries[name] = entry = new Entry { Mode = car.PitMode, StintStart = car.Lap <= 1 ? car.Lap : null };
        }

        // Everyone drives to the pits after the finish, which says nothing about the race anymore.
        entry.IsFinished = car.State is RaceState.Finished or RaceState.Disqualified or RaceState.Retired or RaceState.DidNotFinish;
        if (entry.IsFinished) return;

        var previous = entry.Mode;
        entry.Mode = car.PitMode;
        entry.Lap = car.Lap;

        if (car.PitMode == PitMode.InBox && previous != PitMode.InBox && car.State == RaceState.Racing) entry.Stops++;

        // They may have other tyres now.
        if ((previous == PitMode.InBox && car.PitMode != PitMode.InBox) || (previous == PitMode.InGarage && car.PitMode != PitMode.InGarage))
        {
            entry.TyreName = null;
            entry.ChosenTyre = null;
            entry.StintStart = car.Lap;
            entry.IsLeaving = true;
        }

        // The finish line can be on the way out of the pits, which is not a lap on these tyres.
        if (car.PitMode is not (PitMode.DrivingOut or PitMode.LeavingGarage)) entry.IsLeaving = false;
        else if (entry.IsLeaving) entry.StintStart = car.Lap;
    }

    public void SetTyre(string name, TyreCompound? tyre)
    {
        if (_entries.TryGetValue(name, out var entry)) entry.ChosenTyre = tyre;
    }

    public void SetTyreName(string name, string tyreName)
    {
        if (!_entries.TryGetValue(name, out var entry) || entry.TyreName == tyreName) return;

        // The game knows better than whoever chose before it told.
        entry.TyreName = tyreName;
        entry.ChosenTyre = null;
    }

    public Dictionary<string, LiveCar> GetCars(IEnumerable<string> names, TyreNames tyreNames) => names
        .Where(_entries.ContainsKey)
        .ToDictionary(n => n, n =>
        {
            var entry = _entries[n];

            return new LiveCar(
                IsPitting: !entry.IsFinished && entry.Mode is PitMode.DrivingIn or PitMode.InBox or PitMode.DrivingOut,
                entry.Lap - entry.StintStart,
                entry.Stops,
                entry.ChosenTyre ?? tyreNames.Find(entry.TyreName),
                entry.TyreName);
        }, StringComparer.OrdinalIgnoreCase);
}
