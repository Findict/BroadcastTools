using BroadcastTools.RaceInfo.Components.Pages;

namespace BroadcastTools.RaceInfo.ViewModels
{
    public interface IAnimationItemViewModel
    {
        bool LockWhenActive { get; }

        bool IsActive { get; }

        /// <summary>Shows the item (first page) without running its animation or touching anything on air.</summary>
        void ShowForWarmUp();

        Task RunAnimation(BroadcastDisplay broadcastDisplay);
    }
}