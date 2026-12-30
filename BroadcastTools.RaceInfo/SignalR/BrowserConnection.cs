using Microsoft.AspNetCore.Components.Server.Circuits;

namespace BroadcastTools.RaceInfo.SignalR;

/// <summary>
/// Tells whether the browser that shows a page is still there. The server keeps a page for a few minutes after its
/// browser is gone, in case it comes back.
/// </summary>
public class BrowserConnection : CircuitHandler
{
    public bool IsDown { get; private set; }

    public event Action? Changed;

    public override Task OnConnectionDownAsync(Circuit circuit, CancellationToken cancellationToken) => Set(true);

    public override Task OnConnectionUpAsync(Circuit circuit, CancellationToken cancellationToken) => Set(false);

    private Task Set(bool isDown)
    {
        IsDown = isDown;
        Changed?.Invoke();

        return Task.CompletedTask;
    }
}
