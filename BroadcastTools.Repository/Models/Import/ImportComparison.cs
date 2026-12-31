namespace BroadcastTools.Repository.Models.Import;

/// <summary>What would be gone after replacing everything by what the website has.</summary>
public record ImportComparison(bool IsEmpty, List<string> Series, List<string> Results, List<string> Drivers)
{
    public bool LosesSomething => Series.Count + Results.Count + Drivers.Count > 0;
}
