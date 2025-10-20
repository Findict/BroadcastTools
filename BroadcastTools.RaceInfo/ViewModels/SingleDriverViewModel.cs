using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class SingleDriverViewModel
    {
        public SerieDriver? Driver { get; set; }

        public Team? LiveTeam { get; set; }

        public int? Position { get; set; }

        public bool IsDnf { get; set; }

        public bool IsDriving { get; set; }

        public bool IsReserveDriver { get; set; }
    }
}