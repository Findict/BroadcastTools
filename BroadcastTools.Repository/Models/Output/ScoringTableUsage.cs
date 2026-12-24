namespace BroadcastTools.Repository.Models.Output;

/// <summary>Where a scoring table is used. Changing it changes the standings of races that have results.</summary>
public record ScoringTableUsage(int Races, int RacesWithResults, List<string> SeriesWithResults);
