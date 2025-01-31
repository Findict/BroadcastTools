using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class SelectRaceDialog
    {
        [CascadingParameter]
        private MudDialogInstance? MudDialog { get; set; }

        [Parameter]
        public List<Race>? Races { get; set; }

        public MudSelect<Race>? SelectedRace { get; set; }

        private void Submit() => MudDialog?.Close(DialogResult.Ok(SelectedRace?.Value?.Id));

        private void Cancel() => MudDialog?.Cancel();
    }
}
