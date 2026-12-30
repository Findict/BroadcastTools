using System.Text.RegularExpressions;

namespace BroadcastTools.Ams2;

/// <summary>Guesses who is behind a name in the game, like "Caphalor_[SSR]" or "randers027".</summary>
public static partial class NameMatcher
{
    /// <param name="candidates">The names to choose from. The same key can have several.</param>
    /// <returns>The key of the only candidate that fits best, or null when there is none or more than one.</returns>
    public static int? FindBest(string gameName, IEnumerable<KeyValuePair<int, string>> candidates)
    {
        var best = candidates
            .Select(c => (c.Key, Score: GetScore(Simplify(gameName), Simplify(c.Value))))
            .Where(c => c.Score > 0)
            .GroupBy(c => c.Score)
            .MaxBy(g => g.Key)?
            .Select(c => c.Key)
            .Distinct()
            .ToList();

        return best?.Count == 1 ? best[0] : null;
    }

    /// <summary>Removes the tag of a team or league: "[SSR]_GTIDustin" becomes "GTIDustin".</summary>
    public static string RemoveTag(string name)
    {
        var result = Tag().Replace(name, " ").Trim(' ', '_', '-', '|', '.');

        return result == "" ? name : result;
    }

    private static int GetScore(string gameName, string name)
    {
        if (gameName == "" || name == "") return 0;
        if (gameName == name) return 3;
        if (gameName.TrimEnd(_digits) == name.TrimEnd(_digits) && gameName.TrimEnd(_digits).Length >= 3) return 2;

        // Short names are part of too many others.
        return Math.Min(gameName.Length, name.Length) >= 4 && (gameName.StartsWith(name) || name.StartsWith(gameName)) ? 1 : 0;
    }

    private static readonly char[] _digits = "0123456789".ToCharArray();

    private static string Simplify(string name) => string.Concat(RemoveTag(name).Where(char.IsLetterOrDigit)).ToLowerInvariant();

    [GeneratedRegex(@"\[[^\]]*\]|\([^)]*\)|\{[^}]*\}")]
    private static partial Regex Tag();
}
