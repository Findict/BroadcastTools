using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces
{
    public interface ITeamProcessor
    {
        Task<Team?> GetTeam(int id);

        Task<List<Team>> GetTeams();
        
        Task<List<Team>> GetSeriesTeams(int seriesId);

        Task<bool> AddTeam(CreateTeamModel model);

        Task<bool> UpdateTeam(EditTeamModel model);

        /// <summary>Returns the logo as a PNG image.</summary>
        Task<byte[]?> GetLogo(int teamId);

        /// <summary>Stores a PNG image as the logo, or removes the logo when it is null.</summary>
        Task SetLogo(int teamId, byte[]? image);

        /// <summary>Deletes a team. Its drivers become reserve drivers and keep their results.</summary>
        Task DeleteTeam(int teamId);
    }
}