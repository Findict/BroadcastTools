using Microsoft.AspNetCore.SignalR.Client;

namespace BroadcastTools.RaceInfo.SignalR
{
    /// <summary>Keeps reconnecting for as long as it takes, since nobody can restart an overlay mid-broadcast.</summary>
    internal class EndlessRetryPolicy : IRetryPolicy
    {
        public TimeSpan? NextRetryDelay(RetryContext retryContext)
            => TimeSpan.FromSeconds(Math.Min(retryContext.PreviousRetryCount, 5));
    }
}
