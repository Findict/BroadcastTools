using BroadcastTools.RaceInfo.Components.Views;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Extensions;

public static class DialogServiceExtensions
{
    /// <summary>Asks for confirmation, explaining what will be lost.</summary>
    public static Task<bool> ConfirmLoss(this IDialogService dialogService, string title, string consequences, string confirmText = "Delete") =>
        dialogService.Show(title, consequences, confirmText, "Cancel", isDestructive: true);

    /// <summary>Asks whether to go on with something that can be done over.</summary>
    public static Task<bool> Confirm(this IDialogService dialogService, string title, string message, string confirmText) =>
        dialogService.Show(title, message, confirmText, "Cancel", isDestructive: false);

    public static Task Tell(this IDialogService dialogService, string title, string message) =>
        dialogService.Show(title, message, "Ok", null, isDestructive: false);

    private static async Task<bool> Show(this IDialogService dialogService, string title, string message, string confirmText, string? cancelText, bool isDestructive)
    {
        var parameters = new DialogParameters<ConfirmDialog>
        {
            { x => x.Message, message },
            { x => x.ConfirmText, confirmText },
            { x => x.CancelText, cancelText },
            { x => x.IsDestructive, isDestructive },
        };
        var dialog = await dialogService.ShowAsync<ConfirmDialog>(title, parameters, new DialogOptions { MaxWidth = MaxWidth.ExtraSmall });

        return await dialog.Result is { Canceled: false };
    }
}
