using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface ITeamProcessor
    {
        Task<Team?> GetTeam(int id);

        Task<List<Team>> GetTeams();

        Task<bool> AddTeam(CreateTeamModel model);

        Task<bool> UpdateTeam(EditTeamModel model);
    }
}