namespace BroadcastTools.Ams2.Tests;

public class PitTests
{
    private static GameSimulator StartRace()
    {
        var game = new GameSimulator().Join("A", "B");
        game.StartRace(laps: 40);
        return game;
    }

    [Fact]
    public void Stint_CountsFromTheStart_AndAgainFromTheStop()
    {
        var game = StartRace();
        Assert.Equal(new LiveCar(false, 0, 0, null), game.Snapshot.Cars["A"]);

        game.Send("A", Pit.None, 7);
        Assert.Equal(new LiveCar(false, 6, 0, null), game.Snapshot.Cars["A"]);

        game.Send("A", Pit.DrivingIn, 7);
        Assert.Equal(new LiveCar(true, 6, 0, null), game.Snapshot.Cars["A"]);

        game.Send("A", Pit.InBox, 7);
        game.SendTimings();
        Assert.Equal(new LiveCar(true, 6, 1, null), game.Snapshot.Cars["A"]);

        // The finish line is on the way out, so the lap that starts there is the first of the stint.
        game.Send("A", Pit.DrivingOut, 7);
        Assert.Equal(new LiveCar(true, 0, 1, null), game.Snapshot.Cars["A"]);
        game.Send("A", Pit.DrivingOut, 8);
        game.Send("A", Pit.None, 8);
        Assert.Equal(new LiveCar(false, 0, 1, null), game.Snapshot.Cars["A"]);

        game.Send("A", Pit.None, 12);
        game.Send("A", Pit.InBox, 13);
        Assert.Equal(new LiveCar(true, 5, 2, null), game.Snapshot.Cars["A"]);
        Assert.Equal(0, game.Snapshot.Cars["B"].Stops);
    }

    [Fact]
    public void DrivingThroughThePits_IsNotAStop()
    {
        var game = StartRace();
        game.Send("A", Pit.DrivingIn, 5);
        game.Send("A", Pit.DrivingOut, 5);
        game.Send("A", Pit.None, 6);

        Assert.Equal(0, game.Snapshot.Cars["A"].Stops);
        Assert.Equal(5, game.Snapshot.Cars["A"].StintLaps);
    }

    [Fact]
    public void Tyre_IsKnownFromTheCamera_UntilTheyLeaveTheirBox()
    {
        var game = StartRace();
        game.SendFocus(0, "Soft Slick");
        game.SendFocus(1, "Extreme Wet");

        // Usually the game doesn't tell, which is no reason to forget.
        game.SendFocus(0);
        Assert.Equal(TyreCompound.Soft, game.Snapshot.Cars["A"].Tyre);
        Assert.Equal(TyreCompound.Wet, game.Snapshot.Cars["B"].Tyre);

        game.Send("A", Pit.InBox, 5);
        Assert.Equal(TyreCompound.Soft, game.Snapshot.Cars["A"].Tyre);

        game.Send("A", Pit.DrivingOut, 5);
        Assert.Null(game.Snapshot.Cars["A"].Tyre);
        Assert.Equal(TyreCompound.Wet, game.Snapshot.Cars["B"].Tyre);

        game.Session.SetTyre("A", TyreCompound.Hard);
        Assert.Equal(TyreCompound.Hard, game.Snapshot.Cars["A"].Tyre);
    }

    [Theory]
    [InlineData("Medium", TyreCompound.Medium)]
    [InlineData("HARD", TyreCompound.Hard)]
    [InlineData("Intermediate", TyreCompound.Intermediate)]
    [InlineData("Rain", TyreCompound.Wet)]
    [InlineData("Slick", null)]
    public void Compounds_AreRecognisedByName(string name, TyreCompound? expected)
    {
        var game = StartRace();
        game.SendFocus(0, name);

        Assert.Equal(expected, game.Snapshot.Cars["A"].Tyre);
        Assert.Equal(name, game.Snapshot.Cars["A"].TyreName);
    }

    [Fact]
    public void LinkingAName_CountsForEveryoneOnThoseTyres()
    {
        var game = StartRace();
        game.SendFocus(0, "Slick C3");
        game.SendFocus(1, "Slick C3");
        Assert.Null(game.Snapshot.Cars["A"].Tyre);

        game.Session.TyreNames = game.Session.TyreNames.With("Slick C3", TyreCompound.Medium);
        Assert.Equal(TyreCompound.Medium, game.Snapshot.Cars["A"].Tyre);
        Assert.Equal(TyreCompound.Medium, game.Snapshot.Cars["B"].Tyre);

        // Also when linked again, written differently, or against what the name says.
        game.Session.TyreNames = game.Session.TyreNames.With("SLICK C3", TyreCompound.Hard).With("Soft", TyreCompound.Medium);
        Assert.Equal(TyreCompound.Hard, game.Snapshot.Cars["A"].Tyre);
        game.SendFocus(0, "Soft");
        Assert.Equal(TyreCompound.Medium, game.Snapshot.Cars["A"].Tyre);
        Assert.Equal(2, game.Session.TyreNames.Links.Count);
    }

    [Fact]
    public void TyresChosenByHand_LastUntilTheGameTellsOtherwise()
    {
        var game = StartRace();
        game.SendFocus(0, "Soft");
        game.Session.SetTyre("A", TyreCompound.Hard);
        game.SendFocus(0, "Soft");
        Assert.Equal(TyreCompound.Hard, game.Snapshot.Cars["A"].Tyre);

        game.SendFocus(0, "Medium");
        Assert.Equal(TyreCompound.Medium, game.Snapshot.Cars["A"].Tyre);

        game.Send("A", Pit.InBox, 5);
        game.Send("A", Pit.DrivingOut, 5);
        Assert.Equal(new LiveCar(true, 0, 1, null), game.Snapshot.Cars["A"]);
    }

    [Fact]
    public void StartingHalfway_DoesNotGuessTheStint()
    {
        var game = new GameSimulator().Join("A");
        game.SendSession(SessionType.Race);
        game.SetAll(State.Racing, 9);
        game.SendTimings();
        Assert.Null(game.Snapshot.Cars["A"].StintLaps);

        game.Send("A", Pit.InBox, 10);
        game.Send("A", Pit.None, 11);
        game.Send("A", Pit.None, 13);
        Assert.Equal(new LiveCar(false, 2, 1, null), game.Snapshot.Cars["A"]);
    }

    [Fact]
    public void AfterTheFinish_NobodyIsPitting()
    {
        var game = StartRace();
        game.SetAll(State.Finished, 40);
        game.Send("A", Pit.InBox, 41);

        Assert.False(game.Snapshot.Cars["A"].IsPitting);
        Assert.Equal(0, game.Snapshot.Cars["A"].Stops);
    }

    [Fact]
    public void NewRace_ForgetsEverything_ButGoingToTheMenuDoesNot()
    {
        var game = StartRace();
        game.Session.SetTyre("A", TyreCompound.Soft);
        game.Send("A", Pit.InBox, 5);
        game.SendSession(SessionType.None);
        game.SendSession(SessionType.Race);
        game.SendTimings();
        Assert.Equal(new LiveCar(true, 4, 1, TyreCompound.Soft), game.Snapshot.Cars["A"]);

        game["A"].Pit = Pit.None;
        game.SetAll(State.NotStarted, 1);
        game.SendTimings();
        Assert.Equal(new LiveCar(false, 0, 0, null), game.Snapshot.Cars["A"]);
    }
}
