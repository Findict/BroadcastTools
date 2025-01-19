namespace BroadcastTools.RaceInfo.ViewModels
{
    internal class DriverDropItemViewModel
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public string Column { get; set; } = "NotPresent";

        public string? FlagCode { get; set; }

        public string? TeamColor { get; set; }

        public int? Index { get; set; }

        public int Position => Index == null ? 0 : Index.Value + 1;
    }
}