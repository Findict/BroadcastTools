using BroadcastTools.RaceInfo.SignalR.Models;
using Microsoft.AspNetCore.SignalR.Client;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class BroadcastDisplay
    {
        private Dictionary<string, object?> fieldValues = new();
        private HubConnection? hubConnection;
        private bool showAnimation = false;

        protected override async Task OnInitializedAsync()
        {
            hubConnection = new HubConnectionBuilder()
                .WithUrl(Navigation.ToAbsoluteUri("/raceinfo"))
                .Build();

            hubConnection.On<DriverInfo>("ReceiveMessage", async (driverInfo) =>
            {
                if (!showAnimation)
                {
                    FillValues(driverInfo);

                    fieldValues["name"] = driverInfo?.Name;

                    showAnimation = true;
                    await InvokeAsync(StateHasChanged);
                    await Task.Delay(10000);
                    showAnimation = false;
                    await InvokeAsync(StateHasChanged);
                }
            });

            await hubConnection.StartAsync();
        }

        private string HasValue(string key)
        {
            return fieldValues.ContainsKey(key) ? string.Empty : "d-none";
        }

        private string GetValue(string key)
        {
            if (fieldValues.ContainsKey(key))
            {
                return fieldValues[key]?.ToString() ?? string.Empty;
            }

            return string.Empty;
        }

        private void FillValues(object info)
        {
            var properties = info.GetType().GetProperties();

            foreach (var property in properties)
            {
                var attributes = property.GetCustomAttributes(typeof(InfoKeyAttribute), false);

                foreach (var attribute in attributes)
                {
                    if (attribute is InfoKeyAttribute keyAttribute)
                    {
                        fieldValues[keyAttribute.Key] = property.GetValue(info);
                    }
                }
            }
        }

        public bool IsConnected =>
            hubConnection?.State == HubConnectionState.Connected;

        public async ValueTask DisposeAsync()
        {
            if (hubConnection is not null)
            {
                await hubConnection.DisposeAsync();
            }
        }
    }
}
