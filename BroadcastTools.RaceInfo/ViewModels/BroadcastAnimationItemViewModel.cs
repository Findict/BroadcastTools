using BroadcastTools.RaceInfo.Components.Pages;
using BroadcastTools.RaceInfo.Constants;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class BroadcastAnimationItemViewModel : IAnimationItemViewModel
    {
        private readonly BroadcastAnimationTypes _animationType;

        public BroadcastAnimationItemViewModel(BroadcastAnimationTypes animationType)
        {
            _animationType = animationType;
        }

        public bool IsActive { get; set; }

        public int? MaxPageSize => null;

        public bool NotActivated { get; set; } = true;

        public bool LockWhenActive
            => _animationType == BroadcastAnimationTypes.AutomaticFade;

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
            switch (_animationType)
            {
                case BroadcastAnimationTypes.AutomaticFade:
                    await RunAutomaticFade(broadcastDisplay);
                    break;
                case BroadcastAnimationTypes.ManualToggle:
                    await RunManualToggle(broadcastDisplay);
                    break;
            }
        }

        private async Task RunAutomaticFade(BroadcastDisplay broadcastDisplay)
        {
            IsActive = true;
            NotActivated = false;
            await broadcastDisplay.UpdateView();
            await Task.Delay(10000);
            IsActive = false;
            await broadcastDisplay.UpdateView();
        }

        private async Task RunManualToggle(BroadcastDisplay broadcastDisplay)
        {
            if (IsActive)
            {
                IsActive = false;
                await broadcastDisplay.UpdateView();
            }
            else
            {
                IsActive = true;
                NotActivated = false;
                await broadcastDisplay.UpdateView();
            }
        }
    }
}