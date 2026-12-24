using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>A team with the (at most two) drivers shown next to it.</summary>
public record RaceTeamViewModel(Team Team, IReadOnlyList<SingleDriverViewModel> Drivers);
