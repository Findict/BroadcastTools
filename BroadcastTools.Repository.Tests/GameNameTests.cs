using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;

namespace BroadcastTools.Repository.Tests;

public class GameNameTests
{
    private static async Task<string?[]> GameNames(SeriesFixture fixture)
    {
        await using var db = fixture.CreateContext();
        return (await new DriverProcessor(db).GetDrivers()).OrderBy(d => d.Id).Select(d => d.GameName).ToArray();
    }

    [Fact]
    public async Task LinkingAName_TakesItFromWhoeverHadIt()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);

        await processor.LinkGameName(1, "Racer_[TAG] ");
        Assert.Equal(["Racer_[TAG]", null, null, null], await GameNames(fixture));

        await processor.LinkGameName(2, "Racer_[TAG]");
        Assert.Equal([null, "Racer_[TAG]", null, null], await GameNames(fixture));

        // Linking the same name again changes nothing.
        await processor.LinkGameName(2, "Racer_[TAG]");
        Assert.Equal([null, "Racer_[TAG]", null, null], await GameNames(fixture));
    }

    [Fact]
    public async Task EditingADriver_KeepsChangesOrRemovesTheName()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.LinkGameName(1, "Racer");

        await processor.UpdateDriver(new EditDriverModel { Id = 1, Name = "New name" });
        Assert.Equal("Racer", (await GameNames(fixture))[0]);

        await processor.UpdateDriver(new EditDriverModel { Id = 3, GameName = "Racer" });
        Assert.Equal([null, null, "Racer", null], await GameNames(fixture));

        await processor.UpdateDriver(new EditDriverModel { Id = 3, GameName = "" });
        Assert.Null((await GameNames(fixture))[2]);
    }

    [Fact]
    public async Task EditingADriver_KeepsOrRemovesTheFlag()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);

        await processor.UpdateDriver(new EditDriverModel { Id = 1, FlagCode = "nl" });
        await processor.UpdateDriver(new EditDriverModel { Id = 1, Name = "New name" });
        Assert.Equal("nl", (await processor.GetDriver(1)).FlagCode);

        await processor.UpdateDriver(new EditDriverModel { Id = 1, FlagCode = "" });
        Assert.Null((await processor.GetDriver(1)).FlagCode);
    }

    [Fact]
    public async Task AddingADriver_CanLinkRightAway()
    {
        using var fixture = new SeriesFixture(races: 1);
        var processor = new DriverProcessor(fixture.Context);
        await processor.LinkGameName(1, "Racer");

        await processor.AddDriver(new CreateDriverModel { Name = "Newcomer", GameName = "Racer" });

        Assert.Equal([null, null, null, null, "Racer"], await GameNames(fixture));
    }
}
