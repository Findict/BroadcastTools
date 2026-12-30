using System.Text.Json.Serialization;

namespace BroadcastTools.Ams2;

[JsonConverter(typeof(JsonStringEnumConverter<TyreCompound>))]
public enum TyreCompound
{
    Soft,
    Medium,
    Hard,
    Intermediate,
    Wet,
}

/// <summary>Which compound the game means with a name. The names differ per car, so not all of them speak for themselves.</summary>
public class TyreNames
{
    private readonly Dictionary<string, TyreCompound> _links;

    /// <param name="links">What someone has chosen for a name, which goes before what the name seems to say.</param>
    public TyreNames(IEnumerable<KeyValuePair<string, TyreCompound>>? links = null) =>
        _links = new Dictionary<string, TyreCompound>(links ?? [], StringComparer.OrdinalIgnoreCase);

    public IReadOnlyDictionary<string, TyreCompound> Links => _links;

    public TyreNames With(string name, TyreCompound tyre) => new(_links.Where(l => !_links.Comparer.Equals(l.Key, name)).Append(KeyValuePair.Create(name, tyre)));

    public TyreCompound? Find(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        if (_links.TryGetValue(name, out var linked)) return linked;

        if (Has("inter")) return TyreCompound.Intermediate;
        if (Has("wet") || Has("rain")) return TyreCompound.Wet;
        if (Has("soft")) return TyreCompound.Soft;
        if (Has("medium")) return TyreCompound.Medium;
        if (Has("hard")) return TyreCompound.Hard;

        return null;

        bool Has(string word) => name.Contains(word, StringComparison.OrdinalIgnoreCase);
    }
}
