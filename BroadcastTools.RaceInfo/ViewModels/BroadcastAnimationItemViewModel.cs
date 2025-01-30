using BroadcastTools.RaceInfo.Components.Pages;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastAnimationItemViewModel
    {
        public bool IsActive { get; set; }

        public bool NotActivated { get; set; } = true;

        public string CssClass
            => NotActivated ? "ri-animation-hidden" :
                   IsActive ? "ri-animate-fade-in" :
                              "ri-animate-fade-out";

        internal async Task RunAnimation(BroadcastDisplay broadcastDisplay)
        {
            IsActive = true;
            NotActivated = false;
            await broadcastDisplay.UpdateView();
            await Task.Delay(10000);
            IsActive = false;
            await broadcastDisplay.UpdateView();
        }
    }
}