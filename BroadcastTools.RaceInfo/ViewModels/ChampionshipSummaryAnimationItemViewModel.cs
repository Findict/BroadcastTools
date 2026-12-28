using BroadcastTools.RaceInfo.Components.Pages;

namespace BroadcastTools.RaceInfo.ViewModels
{
    /// <summary>
    /// Goes through the tables of the championship summary, again and again, until it is switched off.
    /// </summary>
    public class ChampionshipSummaryAnimationItemViewModel : IAnimationItemViewModel
    {
        /// <summary>Number of rows that are visible at once, as on the regular screens. A longer table scrolls.</summary>
        public const int VisibleRows = 12;

        /// <summary>How long a table stands still before and after scrolling.</summary>
        public const double HoldSeconds = 5;

        private const double _secondsPerScrolledRow = 1.5;

        private CancellationTokenSource? _cancellation;
        private int _tableIndex;

        public bool IsActive { get; private set; }

        public bool NotActivated { get; private set; } = true;

        public bool LockWhenActive => false;

        public ChampionshipSummaryViewModel? Summary { get; set; }

        public SummaryTable? ActiveTable => Summary?.Tables is { Count: > 0 } tables ? tables[_tableIndex % tables.Count] : null;

        /// <summary>Changes each time a table comes up, so that its animations start from the beginning.</summary>
        public object TableKey { get; private set; } = new();

        public int ScrolledRows => ActiveTable is { } table ? Math.Max(Summary!.GetRowCount(table) - VisibleRows, 0) : 0;

        public double ScrollSeconds => ScrolledRows * _secondsPerScrolledRow;

        public double TableSeconds => HoldSeconds + ScrollSeconds + HoldSeconds;

        public string CssClass
            => NotActivated ? "ri-animation-hidden" :
                   IsActive ? "ri-animate-fade-in" :
                              "ri-animate-fade-out";

        public void ShowForWarmUp()
        {
            IsActive = true;
            NotActivated = false;
        }

        public async Task RunAnimation(BroadcastDisplay broadcastDisplay)
        {
            if (IsActive)
            {
                await Hide(broadcastDisplay);
            }
            else
            {
                await Show(broadcastDisplay);
            }
        }

        public void Stop()
        {
            IsActive = false;
            _cancellation?.Cancel();
        }

        private async Task Show(BroadcastDisplay broadcastDisplay)
        {
            var cancellation = new CancellationTokenSource();

            _cancellation = cancellation;
            _tableIndex = 0;
            IsActive = true;
            NotActivated = false;

            try
            {
                while (!cancellation.IsCancellationRequested)
                {
                    TableKey = new object();
                    await broadcastDisplay.UpdateView();

                    // Without results, drivers and teams only the calendar is left, which doesn't move.
                    var duration = ActiveTable == null ? Timeout.InfiniteTimeSpan : TimeSpan.FromSeconds(TableSeconds);
                    await Task.Delay(duration, cancellation.Token);

                    _tableIndex++;
                }
            }
            catch (OperationCanceledException)
            {
                // Switched off.
            }
        }

        private async Task Hide(BroadcastDisplay broadcastDisplay)
        {
            Stop();
            await broadcastDisplay.UpdateView();

            // Clear the screen after the fade-out, unless it was switched on again.
            await Task.Delay(1000);

            if (IsActive) return;

            NotActivated = true;
            await broadcastDisplay.UpdateView();
        }
    }
}
