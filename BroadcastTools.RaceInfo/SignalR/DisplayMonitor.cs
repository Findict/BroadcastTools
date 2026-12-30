using System.Collections.Concurrent;
using BroadcastTools.RaceInfo.Constants;

namespace BroadcastTools.RaceInfo.SignalR;

/// <summary>A graphic that is on air, with the page it is on when it has more than one.</summary>
public record OnAirGraphic(BroadcastPopupItem Item, int Page = 1, int PageCount = 1, int? DriverId = null);

/// <summary>An open display, and the graphics it shows.</summary>
public record DisplayState(string Style, IReadOnlyList<OnAirGraphic> Graphics);

/// <summary>Knows what is on air, because every open display reports what it shows.</summary>
public class DisplayMonitor
{
    private readonly ConcurrentDictionary<object, DisplayState> _displays = [];

    /// <summary>Raised when a display opens, closes, or shows something else. Not on the thread of the page.</summary>
    public event Action? Changed;

    public IReadOnlyCollection<DisplayState> Displays => [.. _displays.Values];

    /// <summary>The graphic as the display that is furthest behind shows it, or null when it is not on air anywhere.</summary>
    public OnAirGraphic? Find(BroadcastPopupItem item) => _displays.Values
        .SelectMany(d => d.Graphics)
        .Where(g => g.Item == item)
        .MinBy(g => g.Page);

    public void Report(object display, DisplayState state)
    {
        if (_displays.TryGetValue(display, out var known) && known.Style == state.Style && known.Graphics.SequenceEqual(state.Graphics)) return;

        _displays[display] = state;
        Changed?.Invoke();
    }

    public void Remove(object display)
    {
        if (_displays.TryRemove(display, out _)) Changed?.Invoke();
    }
}
