using BroadcastTools.RaceInfo.SignalR.Models;
using Microsoft.AspNetCore.SignalR;

namespace BroadcastTools.RaceInfo.SignalR.Hubs
{
    public class RaceInfoHub(PreloadStore preloadStore) : Hub
    {
        public async Task SendMessage(RaceInfoSignalModel driverInfo)
        {
            await Clients.All.SendAsync("ReceiveMessage", driverInfo);
        }

        public async Task Preload(RaceInfoSignalModel driverInfo)
        {
            preloadStore.Latest = driverInfo;
            await Clients.All.SendAsync("ReceivePreload", driverInfo);
        }

        public RaceInfoSignalModel? GetPreload() => preloadStore.Latest;
    }
}
