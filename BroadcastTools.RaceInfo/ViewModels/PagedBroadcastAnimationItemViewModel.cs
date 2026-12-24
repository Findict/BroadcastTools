using BroadcastTools.RaceInfo.Components.Pages;
using BroadcastTools.RaceInfo.Constants;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public class PagedBroadcastAnimationItemViewModel : IAnimationItemViewModel
    {
        private readonly BroadcastAnimationTypes _animationType;

        public PagedBroadcastAnimationItemViewModel(BroadcastAnimationTypes animationType, int maxPageSize, Func<BroadcastPageViewModel, int> itemCountFunc)
        {
            _animationType = animationType;
            MaxPageSize = maxPageSize;
            GetItemSourceCount = itemCountFunc;
        }

        public bool IsActive { get; set; }

        public bool NotActivated { get; set; } = true;

        public int MaxPageSize { get; set; }

        public int PageCount { get; private set; }

        public int ActivePageIndex { get; private set; } = -1;

        public Func<BroadcastPageViewModel, int> GetItemSourceCount { get; set; }

        public bool LockWhenActive
            => _animationType == BroadcastAnimationTypes.AutomaticFade;

        public string GetPageCssClass(int pageIndex)
            => NotActivated ? "ri-animation-hidden" :
                !IsActive ? "ri-animate-fade-out" :
                pageIndex == ActivePageIndex ? "ri-animate-fade-in" : "ri-animate-fade-out";

        public string CssClass
            => NotActivated ? "ri-animation-hidden" :
                   IsActive ? "ri-animate-fade-in" :
                              "ri-animate-fade-out";

        internal void SetPageCount(BroadcastPageViewModel viewModel)
        {
            var itemCount = GetItemSourceCount(viewModel);

            PageCount = ((itemCount - 1) / MaxPageSize) + 1;
        }

        public void ShowForWarmUp()
        {
            IsActive = true;
            NotActivated = false;
            ActivePageIndex = 0;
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

            for (int i = 0; i < PageCount; i++)
            {
                ActivePageIndex = i;
                await broadcastDisplay.UpdateView();
                await Task.Delay(10000);
            }

            IsActive = false;
            await broadcastDisplay.UpdateView();
        }

        private async Task RunManualToggle(BroadcastDisplay broadcastDisplay)
        {
            NotActivated = false;

            if (IsActive)
            {
                if (ActivePageIndex == PageCount - 1)
                {
                    IsActive = false;
                }
                else
                {
                    ActivePageIndex++;
                }
            }
            else
            {
                ActivePageIndex = 0;
                IsActive = true;
            }

            await broadcastDisplay.UpdateView();

            if (IsActive == false)
            {
                await Task.Delay(2000);

                if (IsActive == false)
                {
                    NotActivated = true;
                    ActivePageIndex = 0;
                    await broadcastDisplay.UpdateView();
                }
            }
        }
    }
}