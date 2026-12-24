using BroadcastTools.RaceInfo.SignalR.Models;

namespace BroadcastTools.RaceInfo.SignalR
{
    /// <summary>Remembers the last preloaded data, so overlays opened or reloaded later can warm up too.</summary>
    public class PreloadStore
    {
        public RaceInfoSignalModel? Latest { get; set; }
    }
}
