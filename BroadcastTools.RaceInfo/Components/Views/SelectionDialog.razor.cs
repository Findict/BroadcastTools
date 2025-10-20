using BroadcastTools.RaceInfo.ViewModels;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class SelectionDialog
    {
        [CascadingParameter]
        private IMudDialogInstance? MudDialog { get; set; }

        [Parameter]
        public List<SelectionDialogViewModel>? Items { get; set; }

        public MudSelect<SelectionDialogViewModel>? SelectedItem { get; set; }

        private void Submit() => MudDialog?.Close(DialogResult.Ok(SelectedItem?.Value?.Key));

        private void Cancel() => MudDialog?.Cancel();
    }
}
