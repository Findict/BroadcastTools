
namespace BroadcastTools.RaceInfo.SignalR.Models
{
    [AttributeUsage(AttributeTargets.Property)]
    internal class InfoKeyAttribute : Attribute
    {
        public InfoKeyAttribute(string key)
        {
            Key = key;
        }

        public string Key { get; }
    }
}