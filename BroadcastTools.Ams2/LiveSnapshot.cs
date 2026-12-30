namespace BroadcastTools.Ams2;

/// <param name="Name">The name used in the game.</param>
/// <param name="IsDnf">Retired, disqualified, or left before the race was over.</param>
/// <param name="BestLap">In seconds, in this session.</param>
public record LiveDriver(string Name, int Position, int Lap, bool IsDnf, float? BestLap);

/// <param name="IsPitting">Somewhere in the pit lane, so not in the garage.</param>
/// <param name="StintLaps">Laps completed since the start or the last stop. Null when we weren't following the game at that time.</param>
/// <param name="Tyre">Null when nobody knows, or when nobody has told yet what <paramref name="TyreName"/> is.</param>
/// <param name="TyreName">What the game calls the tyres. Only known for cars that have been on camera, and not always.</param>
public record LiveCar(bool IsPitting, int? StintLaps, int Stops, TyreCompound? Tyre, string? TyreName = null);

/// <summary>What is going on in the game at one moment.</summary>
public record LiveSnapshot
{
    public static readonly LiveSnapshot Empty = new();

    /// <summary>False once the game has been quiet for a few seconds.</summary>
    public bool IsReceiving { get; init; }

    public SessionType Session { get; init; }

    public string? Track { get; init; }

    /// <summary>The lap the leader is on.</summary>
    public int? Lap { get; init; }

    public int? TotalLaps { get; init; }

    public TimeSpan? TimeRemaining { get; init; }

    /// <summary>Everyone in the session right now, in order.</summary>
    public IReadOnlyList<LiveDriver> Drivers { get; init; } = [];

    /// <summary>The pit stops and tyres of everyone in the session, by the name of the driver.</summary>
    public IReadOnlyDictionary<string, LiveCar> Cars { get; init; } = new Dictionary<string, LiveCar>();

    /// <summary>The name of the driver the camera follows.</summary>
    public string? FocusedDriver { get; init; }

    /// <summary>
    /// The order to show: that of the current session, and after a race that of the race, until it is released.
    /// Includes drivers who left during the race. Drivers who are out come last.
    /// </summary>
    public IReadOnlyList<LiveDriver> Standings { get; init; } = [];

    public bool StandingsAreFromRace { get; init; }

    /// <summary>The standings are of a race that is over, while the game has moved on to something else.</summary>
    public bool IsHoldingRace { get; init; }

    /// <summary>Someone still has to finish.</summary>
    public bool IsRaceRunning { get; init; }

    /// <summary>Cars whose driver is not known yet. The game only sends the names every two minutes.</summary>
    public int UnnamedCars { get; init; }
}
