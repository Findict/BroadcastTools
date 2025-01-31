using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class SingleDriverViewModel
    {
        public Driver? Driver { get; set; }

        public Team? LiveTeam { get; internal set; }

        public int? Position { get; set; }

        public bool IsDnf { get; set; }

        public bool IsDriving { get; set; }

        public bool IsReserveDriver { get; set; }
    }
}