using MudBlazor;

namespace BroadcastTools.RaceInfo.Extensions;

public static class DialogServiceExtensions
{
    /// <summary>Asks for confirmation, explaining what will be lost.</summary>
    public static async Task<bool> Confirm(this IDialogService dialogService, string title, string consequences, string confirmText = "Delete") =>
        await dialogService.ShowMessageBox(title, consequences, confirmText, cancelText: "Cancel", options: new DialogOptions { MaxWidth = MaxWidth.ExtraSmall }) == true;
}
