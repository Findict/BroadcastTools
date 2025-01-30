using BroadcastTools.RaceInfo.SignalR.Models;
using Microsoft.AspNetCore.SignalR;

namespace BroadcastTools.RaceInfo.SignalR.Hubs
{
    public class RaceInfoHub : Hub
    {
        public async Task SendMessage(RaceInfoSignalModel driverInfo)
        {
            await Clients.All.SendAsync("ReceiveMessage", driverInfo);
        }
    }
}
