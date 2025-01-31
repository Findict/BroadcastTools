using BroadcastTools.RaceInfo.Components.Pages;

namespace BroadcastTools.RaceInfo.ViewModels
{
    internal interface IAnimationItemViewModel
    {
        bool LockWhenActive { get; }

        bool IsActive { get; }

        Task RunAnimation(BroadcastDisplay broadcastDisplay);
    }
}