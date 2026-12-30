namespace BroadcastTools.Ams2;

/// <summary>Follows the game by reading its UDP packets one by one. Not thread-safe.</summary>
public class Ams2Session
{
    private const int SecondsPerDay = 24 * 60 * 60;

    private static readonly TimeSpan _quietAfter = TimeSpan.FromSeconds(5);

    private readonly SlotName[] _names = new SlotName[Packets.Slots];
    private readonly LiveDriver?[] _driversBySlot = new LiveDriver?[Packets.Slots];
    private readonly Dictionary<string, float> _bestLaps = [];
    private readonly PitTracker _pits = new();

    private DateTime? _lastPacket;
    private SessionType _session;
    private string? _track;
    private int? _totalLaps;
    private float _timeRemaining = -1;
    private int _focusedSlot = -1;
    private uint? _slotVersion;
    private int _unnamedCars;
    private List<LiveDriver> _drivers = [];

    private RaceTracker? _race;

    /// <summary>A race that is over, while another session is already going on.</summary>
    private RaceTracker? _heldRace;

    /// <param name="now">When the packet was received, which is in the past for a recording.</param>
    /// <returns>Whether it was a packet we know.</returns>
    public bool Apply(ReadOnlySpan<byte> packet, DateTime now)
    {
        var type = Packets.GetType(packet);

        switch (type)
        {
            case PacketType.Telemetry:
                _focusedSlot = Packets.ReadFocusedSlot(packet);
                if (FocusedDriver is { } focused && Packets.ReadFocusedTyre(packet) is { } tyre) _pits.SetTyreName(focused.Name, tyre);
                break;
            case PacketType.Race:
                (_track, _totalLaps) = Packets.ReadRace(packet);
                break;
            case PacketType.Participants:
                foreach (var name in Packets.ReadNames(packet).Where(n => n.Slot < _names.Length)) _names[name.Slot] = name;
                break;
            case PacketType.GameState:
                ChangeSession(Packets.ReadSession(packet));
                break;
            case PacketType.Timings:
                _slotVersion = Packets.ReadSlotVersion(packet);
                _timeRemaining = Packets.ReadTimeRemaining(packet);
                UpdateDrivers(Packets.ReadTimings(packet), now);
                break;
            case PacketType.TimeStats:
                // When drivers leave, these can already use the new slots before the timings do.
                if (Packets.ReadSlotVersion(packet) == _slotVersion) UpdateBestLaps(Packets.ReadBestLaps(packet));
                break;
            default:
                return false;
        }

        _lastPacket = now;
        return true;
    }

    /// <summary>Stops showing the race that is over, and goes back to the session that is going on now.</summary>
    public void ReleaseRace()
    {
        if (_heldRace != null) _heldRace = null;
        else if (_session != SessionType.Race) _race = null;
    }

    /// <summary>What the names of the tyres mean. Applies right away to everyone who is on them.</summary>
    public TyreNames TyreNames { get; set; } = new();

    /// <summary>The name of someone's tyres, when it is known from elsewhere than the packets.</summary>
    public void SetTyreName(string name, string tyreName) => _pits.SetTyreName(name, tyreName);

    /// <summary>For when the game doesn't tell. Forgotten after the next stop.</summary>
    public void SetTyre(string name, TyreCompound? tyre) => _pits.SetTyre(name, tyre);

    public LiveSnapshot GetSnapshot(DateTime now)
    {
        var isReceiving = now - _lastPacket < _quietAfter;
        var isInSession = isReceiving && _session != SessionType.None;
        var race = _heldRace ?? _race;

        return new LiveSnapshot
        {
            IsReceiving = isReceiving,
            Session = isReceiving ? _session : SessionType.None,
            Track = isInSession ? _track : null,
            Lap = isInSession && _drivers.Count > 0 ? _drivers.Max(d => d.Lap) : null,
            TotalLaps = isInSession ? _totalLaps : null,
            TimeRemaining = isInSession && _totalLaps == null && _timeRemaining is >= 0 and < SecondsPerDay ? TimeSpan.FromSeconds(_timeRemaining) : null,
            Drivers = isInSession ? _drivers : [],
            Cars = isInSession ? _pits.GetCars(_drivers.Select(d => d.Name), TyreNames) : LiveSnapshot.Empty.Cars,
            FocusedDriver = isInSession ? FocusedDriver?.Name : null,
            Standings = race?.GetStandings() ?? _drivers,
            StandingsAreFromRace = race != null,
            IsHoldingRace = _heldRace != null || (_race != null && _session != SessionType.Race),
            IsRaceRunning = isReceiving && _session == SessionType.Race && _heldRace == null && _race?.IsRunning == true,
            UnnamedCars = isInSession ? _unnamedCars : 0,
        };
    }

    private LiveDriver? FocusedDriver => _focusedSlot >= 0 && _focusedSlot < _driversBySlot.Length ? _driversBySlot[_focusedSlot] : null;

    private void ChangeSession(SessionType session)
    {
        if (session == _session) return;

        _session = session;
        Array.Clear(_driversBySlot);
        _unnamedCars = 0;
        _bestLaps.Clear();

        // Without a session the last order stays: that is simply the menu, and we may come back to the same race.
        if (session is SessionType.None or SessionType.Race) return;

        _drivers = [];
        _pits.Clear();

        // A race that never got going is not worth keeping.
        if (_race is { LeaderLap: < 2 }) _race = null;
    }

    private void UpdateDrivers(List<SlotTiming> timings, DateTime now)
    {
        if (_session == SessionType.None) return;

        var present = new List<(LiveDriver Driver, RaceState State)>();
        var cars = new List<SlotTiming>();
        Array.Clear(_driversBySlot);
        _unnamedCars = 0;

        foreach (var car in timings.Where(t => t.IsActive))
        {
            var name = FindName(car);

            if (name == null)
            {
                if (car.IsHuman) _unnamedCars++;
                continue;
            }

            if (IsSafetyCar(name) || present.Any(p => p.Driver.Name == name)) continue;

            var driver = new LiveDriver(name, car.Position, car.Lap, IsDnf: false, _bestLaps.TryGetValue(name, out var best) ? best : null);

            _driversBySlot[car.Slot] = driver;
            present.Add((driver, car.State));
            cars.Add(car);
        }

        // Nobody at all means that the session is still loading.
        if (present.Count == 0) return;

        _drivers = present.Select(p => p.Driver).OrderBy(d => d.Position).ToList();

        if (_session == SessionType.Race) UpdateRace(present, now);

        foreach (var ((driver, _), car) in present.Zip(cars)) _pits.Update(driver.Name, car);
    }

    private void UpdateRace(List<(LiveDriver Driver, RaceState State)> present, DateTime now)
    {
        if (_race == null || _race.IsOtherRace(present))
        {
            // A race that is stopped and started again replaces the first attempt, but a finished one has to be submitted.
            if (_race?.IsLeaderFinished == true) _heldRace ??= _race;
            _race = new RaceTracker();
            _pits.Clear();
        }

        _race.Update(present, now);
    }

    private void UpdateBestLaps(float?[] bestLaps)
    {
        foreach (var (slot, time) in bestLaps.Index())
        {
            if (time == null || _driversBySlot[slot] is not { } driver) continue;

            _bestLaps[driver.Name] = time.Value;
            if (_session == SessionType.Race) _race?.SetBestLap(driver.Name, time.Value);
        }
    }

    /// <summary>
    /// The names are sent less often than the timings, so after someone joins or leaves they can be of whoever had that
    /// slot before. The index tells whether they belong together.
    /// </summary>
    private string? FindName(SlotTiming car)
    {
        var name = _names[car.Slot];

        if (IsMatch(name)) return name.Name;

        // An index is only unique among players, not among cars driven by the game.
        return car.IsHuman ? _names.FirstOrDefault(IsMatch).Name : null;

        bool IsMatch(SlotName candidate) =>
            !string.IsNullOrEmpty(candidate.Name) && candidate.Index == car.Index && car.IsHuman != IsDrivenByGame(candidate.Name);
    }

    private static bool IsDrivenByGame(string name) => name.EndsWith("(AI)", StringComparison.Ordinal);

    private static bool IsSafetyCar(string name) => IsDrivenByGame(name) && name.StartsWith("Safety Car", StringComparison.Ordinal);
}
