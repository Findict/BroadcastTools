namespace BroadcastTools.Ams2.Tests;

public class NameMatcherTests
{
    private static readonly string[] _drivers = ["Speedy", "J. Racer", "Max", "Fast_44", "Fast_55", "Turbo", "Turbolino"];

    [Theory]
    [InlineData("[TAG]_Speedy", "Speedy")]
    [InlineData("speedy027_[TAG]", "Speedy")]
    [InlineData("J.Racer", "J. Racer")]
    [InlineData("j racer?", "J. Racer")]
    [InlineData("Fast_55", "Fast_55")]
    [InlineData("Speedy GR3AT", "Speedy")]
    [InlineData("Turbo", "Turbo")]
    [InlineData("Max", "Max")]
    [InlineData("Maximilian", null)]
    [InlineData("Fast", null)]
    [InlineData("Somebody", null)]
    [InlineData("[TAG]", null)]
    [InlineData("???", null)]
    public void FindBest(string gameName, string? expected)
    {
        var key = NameMatcher.FindBest(gameName, _drivers.Index().Select(d => KeyValuePair.Create(d.Index, d.Item)));

        Assert.Equal(expected, key == null ? null : _drivers[key.Value]);
    }

    [Theory]
    [InlineData("[TAG]_Speedy", "Speedy")]
    [InlineData("Speedy [TAG]", "Speedy")]
    [InlineData("Speedy", "Speedy")]
    [InlineData("[TAG]", "[TAG]")]
    public void RemoveTag(string gameName, string expected) => Assert.Equal(expected, NameMatcher.RemoveTag(gameName));
}
