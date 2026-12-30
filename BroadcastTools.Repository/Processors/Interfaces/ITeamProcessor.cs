using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface ITeamProcessor
    {
        Task<Team?> GetTeam(int id);

        Task<List<Team>> GetTeams();
        
        Task<List<Team>> GetSeriesTeams(int seriesId);

        Task<bool> UpdateTeam(EditTeamModel model);

        /// <summary>Lets a team use a logo, or none when it is null.</summary>
        Task SetLogo(int teamId, int? logoId);

        /// <summary>Deletes a team. Its drivers become reserve drivers and keep their results.</summary>
        Task DeleteTeam(int teamId);
    }
}