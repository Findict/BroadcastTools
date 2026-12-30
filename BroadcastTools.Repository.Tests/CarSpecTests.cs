using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors;
using Xunit;

namespace BroadcastTools.Repository.Tests;

public class CarSpecTests
{
    [Fact]
    public async Task Teams_share_a_car_type_and_all_get_its_changes()
    {
        using var series = new SeriesFixture(races: 1);
        var carSpecs = new CarSpecProcessor(series.Context);
        var processor = new SeriesProcessor(series.Context);
        var id = await carSpecs.AddCarSpec(new CreateCarSpecModel { Name = "McLaren", Short = "M", Color = "#777777" });
        await processor.EditTeam(new EditSeriesTeamModel { SeriesId = SeriesFixture.SeriesId, TeamId = 1, Name = "Team 1", CarSpecId = id });
        // Has no drivers, which makes no difference.
        await processor.AddTeam(new CreateSeriesTeamModel { SeriesId = SeriesFixture.SeriesId, Name = "Team 5", CarSpecId = id });

        await carSpecs.EditCarSpec(new EditCarSpecModel { Id = id, Name = "MP4", Short = "4", Color = "#888888" });

        var details = await series.Load();
        Assert.Equal(["4", null, null, null, "4"], details.Teams.OrderBy(t => t.Id).Select(t => t.CarSpec?.Short));
        Assert.Equal("4", details.Participants.Single(p => p.DriverId == 1).Team?.CarSpec?.Short);
        var saved = Assert.Single(await carSpecs.GetCarSpecs());
        Assert.Equal(("MP4", "#888888"), (saved.Name, saved.Color));
        Assert.Equal(["Team 1", "Team 5"], saved.Teams.Select(t => t.Name));
    }

    [Fact]
    public async Task Deleting_a_car_type_keeps_its_teams()
    {
        using var series = new SeriesFixture(races: 1);
        var carSpecs = new CarSpecProcessor(series.Context);
        var id = await carSpecs.AddCarSpec(new CreateCarSpecModel { Name = "McLaren", Short = "M", Color = "#777777" });
        await new SeriesProcessor(series.Context).EditTeam(new EditSeriesTeamModel { SeriesId = SeriesFixture.SeriesId, TeamId = 1, Name = "Team 1", CarSpecId = id });

        await carSpecs.DeleteCarSpec(id);

        Assert.Empty(await carSpecs.GetCarSpecs());
        var teams = (await series.Load()).Teams;
        Assert.Equal(4, teams.Count);
        Assert.All(teams, t => Assert.Null(t.CarSpec));
    }
}
