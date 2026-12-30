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

    [Fact]
    public void SeveralNamesOfTheSamePerson_AreNotAmbiguous()
    {
        KeyValuePair<int, string>[] names = [new(1, "randers"), new(1, "randers027_[SSR]"), new(2, "Findict")];

        Assert.Equal(1, NameMatcher.FindBest("randers_[TAG]", names));
        Assert.Equal(1, NameMatcher.FindBest("randers99", names));
        Assert.Null(NameMatcher.FindBest("randers99", [.. names, new(3, "Randers1")]));
    }
}
