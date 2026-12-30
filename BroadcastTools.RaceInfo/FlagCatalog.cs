using System.Globalization;

namespace BroadcastTools.RaceInfo;

public record Flag(string Code, string Name);

/// <summary>Every flag there is an image of, with the name of its country.</summary>
public class FlagCatalog
{
    // Codes that are not a country of their own, or that have no name in .NET.
    private static readonly Dictionary<string, string> _otherNames = new()
    {
        ["arab"] = "Arab League",
        ["asean"] = "ASEAN",
        ["cefta"] = "CEFTA",
        ["cp"] = "Clipperton Island",
        ["dg"] = "Diego Garcia",
        ["eac"] = "East African Community",
        ["eh"] = "Western Sahara",
        ["es-ct"] = "Catalonia",
        ["es-ga"] = "Galicia",
        ["es-pv"] = "Basque Country",
        ["eu"] = "European Union",
        ["gb-eng"] = "England",
        ["gb-nir"] = "Northern Ireland",
        ["gb-sct"] = "Scotland",
        ["gb-wls"] = "Wales",
        ["ic"] = "Canary Islands",
        ["pc"] = "Pacific Community",
        ["sh-ac"] = "Ascension Island",
        ["sh-hl"] = "Saint Helena",
        ["sh-ta"] = "Tristan da Cunha",
        ["un"] = "United Nations",
    };

    private readonly Dictionary<string, Flag> _byCode;

    public FlagCatalog(IWebHostEnvironment environment)
    {
        All =
        [
            .. environment.WebRootFileProvider.GetDirectoryContents("flags/4x3")
                .Where(f => Path.GetExtension(f.Name) == ".svg") // Building adds compressed copies.
                .Select(f => Path.GetFileNameWithoutExtension(f.Name))
                .Where(code => code != "xx")
                .Select(code => new Flag(code, FindName(code)))
                .OrderBy(f => f.Name, StringComparer.CurrentCultureIgnoreCase)
        ];
        _byCode = All.ToDictionary(f => f.Code, StringComparer.OrdinalIgnoreCase);
    }

    public IReadOnlyList<Flag> All { get; }

    public string? GetName(string? code) => string.IsNullOrEmpty(code) ? null : _byCode.GetValueOrDefault(code)?.Name ?? code.ToUpperInvariant();

    private static string FindName(string code)
    {
        if (_otherNames.TryGetValue(code, out var name)) return name;

        try
        {
            return new RegionInfo(code.ToUpperInvariant()).EnglishName;
        }
        catch (ArgumentException)
        {
            return code.ToUpperInvariant();
        }
    }
}
