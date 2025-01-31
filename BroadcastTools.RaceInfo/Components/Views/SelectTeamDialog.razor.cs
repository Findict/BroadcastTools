using BroadcastTools.Repository.Models.Output;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class SelectTeamDialog
    {
        [CascadingParameter]
        private MudDialogInstance? MudDialog { get; set; }

        [Parameter]
        public List<Team>? Teams { get; set; }

        public MudSelect<Team>? SelectedTeam { get; set; }

        private void Submit() => MudDialog?.Close(DialogResult.Ok(SelectedTeam?.Value?.Id));

        private void Cancel() => MudDialog?.Cancel();
    }
}
