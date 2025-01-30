using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Pages
{
    public partial class CreateForms
    {
        private CreateDriverModel _createDriverForm = new();
        private CreateTeamModel _createTeamForm = new();
        private List<TeamDropDownViewModel> _createDriver_teamDropDownItems = new();
        private MudSelect<TeamDropDownViewModel> _createDriver_teamSelect;

        protected override async Task OnInitializedAsync()
        {
            var drivers = await _driverProcessor.GetDrivers();
            await UpdateTeams();
        }

        private async Task UpdateTeams()
        {
            var teams = await _teamProcessor.GetTeams();

            _createDriver_teamDropDownItems.Clear();
            _createDriver_teamDropDownItems.Add(null);

            foreach (var team in teams)
            {
                _createDriver_teamDropDownItems.Add(new()
                {
                    Id = team.Id,
                    Name = team.Name,
                    Color = team.Color,
                    FlagCode = team.FlagCode,
                });
            }
        }

        private async Task CreateDriver()
        {
            var selectedTeam = _createDriver_teamSelect.SelectedValues?.FirstOrDefault();

            _createDriverForm.TeamId = selectedTeam?.Id;

            await _driverProcessor.AddDriver(_createDriverForm);

            _createDriverForm.Name = null;
            _createDriverForm.DriverNumber = null;
            _createDriverForm.FlagCode = null;
            await _createDriver_teamSelect.Clear();
        }

        private async Task CreateTeam()
        {
            await _teamProcessor.AddTeam(_createTeamForm);

            _createTeamForm.Name = null;
            _createTeamForm.ShortName = null;
            _createTeamForm.Color = null;
            _createTeamForm.FlagCode = null;

            await UpdateTeams();
        }
    }
}
