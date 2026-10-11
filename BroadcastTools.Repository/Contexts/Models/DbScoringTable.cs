using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models;

[PrimaryKey(nameof(Id))]
internal class DbScoringTable
{
    public int Id { get; set; }

    public int FastestLapPoints { get; set; }

    public string Name { get; set; }

    public List<DbScoring>? Scorings { get; set; }

    public List<DbRace>? Races { get; set; }
}