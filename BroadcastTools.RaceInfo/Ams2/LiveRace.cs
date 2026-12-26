using BroadcastTools.Ams2;

namespace BroadcastTools.RaceInfo.Ams2;

/// <summary>What is going on in the game, shared by all pages. Fed by <see cref="Ams2Listener"/>.</summary>
public class LiveRace
{
    private readonly Lock _lock = new();
    private readonly Ams2Session _session = new();
    private TimeSpan _delay;
    private bool _automaticOrder = true;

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

        lock (_lock) Current = _session.GetSnapshot(DateTime.UtcNow - _delay);

        if (wasReceiving || Current.IsReceiving) Updated?.Invoke();
    }

    /// <summary>Lets go of the order of a race that is over, to follow the current session again.</summary>
    public void ReleaseRace()
    {
        lock (_lock)
        {
            _session.ReleaseRace();
            Current = _session.GetSnapshot(DateTime.UtcNow - _delay);
        }

        Updated?.Invoke();
    }
}
