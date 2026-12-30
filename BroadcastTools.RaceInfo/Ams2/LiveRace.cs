using BroadcastTools.Ams2;

namespace BroadcastTools.RaceInfo.Ams2;

/// <summary>What is going on in the game, shared by all pages. Fed by <see cref="Ams2Listener"/>.</summary>
public class LiveRace
{
    private readonly Lock _lock = new();
    private readonly Ams2Session _session = new();
    private TimeSpan _delay;
    private bool _automaticOrder = true;
    private readonly SettingsStore _settings;

    public LiveRace(SettingsStore settings)
    {
        _settings = settings;
        _session.TyreNames = new TyreNames(settings.TyreLinks);
    }

    /// <summary>Raised twice a second while the game is sending, and not on the thread of the page.</summary>
    public event Action? Updated;

    public LiveSnapshot Current { get; private set; } = LiveSnapshot.Empty;

    /// <summary>Why nothing can be received, if that's the case.</summary>
    public string? Problem { get; set; }

    public bool IsReplay { get; set; }

    /// <summary>Whether the control page follows the order in the game. Kept here so it survives a refresh of the page.</summary>
    public bool AutomaticOrder
    {
        get => _automaticOrder;
        set
        {
            _automaticOrder = value;
            Updated?.Invoke();
        }
    }

    /// <param name="receivedAt">In UTC. In the past for a recording.</param>
    public void Receive(ReadOnlySpan<byte> packet, DateTime receivedAt)
    {
        lock (_lock)
        {
            if (_session.Apply(packet, receivedAt)) _delay = DateTime.UtcNow - receivedAt;
        }
    }

    public void Publish()
    {
        var wasReceiving = Current.IsReceiving;

        // During a replay, the game on this computer has nothing to do with it.
        var tyre = IsReplay ? null : SharedMemory.ReadTyre();

        lock (_lock)
        {
            if (tyre != null) _session.SetTyreName(tyre.Value.Driver, tyre.Value.Tyre);
            Current = _session.GetSnapshot(DateTime.UtcNow - _delay);
        }

        if (wasReceiving || Current.IsReceiving) Updated?.Invoke();
    }

    /// <summary>Remembers the tyres someone is on, until their next stop.</summary>
    public void SetTyre(string driver, TyreCompound? tyre) => Change(session => session.SetTyre(driver, tyre));

    /// <summary>Remembers for good which compound the game means with a name.</summary>
    public void LinkTyre(string tyreName, TyreCompound tyre) => Change(session =>
    {
        session.TyreNames = session.TyreNames.With(tyreName, tyre);
        _settings.TyreLinks = session.TyreNames.Links;
    });

    /// <summary>Lets go of the order of a race that is over, to follow the current session again.</summary>
    public void ReleaseRace() => Change(session => session.ReleaseRace());

    private void Change(Action<Ams2Session> change)
    {
        lock (_lock)
        {
            change(_session);
            Current = _session.GetSnapshot(DateTime.UtcNow - _delay);
        }

        Updated?.Invoke();
    }
}
