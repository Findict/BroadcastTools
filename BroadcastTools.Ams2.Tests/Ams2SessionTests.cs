namespace BroadcastTools.Ams2.Tests;

public class Ams2SessionTests
{
    [Fact]
    public void Practice_ShowsSessionTrackTimeAndFocus()
    {
        var game = new GameSimulator().Join("A", "B", "C");
        game.SendSession(SessionType.Practice);
        game.SendRace("Monza", "Junior", 0x8000 | 6);
        game.SetOrder("C", "A", "B");
        game.SendTimings(timeRemaining: 754);
        game.SendFocus(1);

        var snapshot = game.Snapshot;

        Assert.True(snapshot.IsReceiving);
        Assert.Equal(SessionType.Practice, snapshot.Session);
        Assert.Equal("Monza Junior", snapshot.Track);
        Assert.Null(snapshot.TotalLaps);
        Assert.Equal(TimeSpan.FromSeconds(754), snapshot.TimeRemaining);
        Assert.Equal("B", snapshot.FocusedDriver);
        Assert.Equal("C A B", game.Standings);
        Assert.False(snapshot.StandingsAreFromRace);
    }

    [Fact]
    public void MoreThan16Drivers_GetTheirNamesFromSeveralPackets()
    {
        var names = Enumerable.Range(1, 20).Select(i => $"Driver{i}").ToArray();
        var game = new GameSimulator().Join(names);
        game.StartRace();

        Assert.Equal(names, game.Snapshot.Standings.Select(d => d.Name));
    }

    [Fact]
    public void SafetyCar_IsNotADriver_AlsoWhenItSharesAnIndex()
    {
        var game = new GameSimulator();
        game.Cars.Add(new Car("Host", 640) { Position = 2 });
        game.Cars.Add(new Car("Safety Car  (AI)", 640, isHuman: false) { Position = 3 });
        game.Cars.Add(new Car("Computer (AI)", 640, isHuman: false) { Position = 1 });
        game.SendNames();
        game.StartRace();

        Assert.Equal("Computer (AI) Host", game.Standings);
    }

    [Fact]
    public void NewDriver_IsCountedUntilTheNameArrives()
    {
        var game = new GameSimulator().Join("A");
        game.StartRace();
        game.Cars.Add(new Car("B", 9999) { Position = 2, State = State.Racing });
        game.SendTimings();

        Assert.Equal("A", game.Standings);
        Assert.Equal(1, game.Snapshot.UnnamedCars);

        game.SendNames();
        game.SendTimings();

        Assert.Equal("A B", game.Standings);
        Assert.Equal(0, game.Snapshot.UnnamedCars);
    }

    [Fact]
    public void LeavingDuringTheRace_IsADnf_ButOnlyAfterAWhile()
    {
        var game = new GameSimulator().Join("A", "B", "C", "D");
        game.StartRace();
        game.SetAll(State.Racing, 4);
        game.SendTimings();

        // The names are still the old ones, so the slots of C and D don't match them anymore.
        game.Leave("B", sendNames: false);
        game.SendTimings();
        Assert.Equal("A B C D", game.Standings);

        game.SendNames();
        game.SendTimings(afterSeconds: 11);
        Assert.Equal("A C D B(x)", game.Standings);

        game.Join("B");
        (game["B"].State, game["B"].Lap) = (State.Racing, 4);
        game.SendTimings();
        Assert.Equal("A C D B", game.Standings);
    }

    [Fact]
    public void DriversOut_AreOrderedByHowLongTheyLasted()
    {
        var game = new GameSimulator().Join("A", "B", "C", "D");
        game.StartRace();
        game["C"].State = State.Retired;
        game.SendTimings();
        game["A"].Lap = game["B"].Lap = game["D"].Lap = 5;
        game.SendTimings();
        game["A"].State = State.Retired;
        game.SetOrder("B", "D", "A", "C");
        game.SendTimings();

        Assert.Equal("B D A(x) C(x)", game.Standings);
    }

    [Fact]
    public void LeavingAfterTheFinish_KeepsThePlace()
    {
        var game = new GameSimulator().Join("A", "B", "C", "D");
        game.StartRace();
        game.SetAll(State.Racing, 10);
        game.SendTimings();

        game["A"].State = State.Finished;
        game["B"].State = State.Finished;
        game.SendTimings();
        Assert.True(game.Snapshot.IsRaceRunning);

        game.Leave("A");
        game.SendTimings();
        game.Leave("B");
        game.SendTimings(afterSeconds: 30);
        Assert.Equal("A B C D", game.Standings);

        // Overtaking behind them is still possible.
        game.SetOrder("D", "C");
        game["C"].State = game["D"].State = State.Finished;
        game.SendTimings();
        Assert.Equal("A B D C", game.Standings);
        Assert.False(game.Snapshot.IsRaceRunning);
    }

    [Fact]
    public void FinishedRace_IsKeptUntilReleased()
    {
        var game = new GameSimulator().Join("A", "B");
        game.StartRace();
        game.SetAll(State.Finished, 11);
        game.SendTimings();

        game.SendSession(SessionType.None);
        Assert.Equal("A B", game.Standings);

        game.SendSession(SessionType.Practice);
        game.SetAll(State.Racing, 1);
        game.SetOrder("B", "A");
        game.SendTimings(timeRemaining: 100);
        Assert.Equal("A B", game.Standings);
        Assert.True(game.Snapshot.IsHoldingRace);

        // Also when the next race starts already.
        game.StartRace();
        Assert.Equal("A B", game.Standings);
        Assert.True(game.Snapshot.IsHoldingRace);

        game.Session.ReleaseRace();
        Assert.Equal("B A", game.Standings);
        Assert.False(game.Snapshot.IsHoldingRace);
        Assert.True(game.Snapshot.IsRaceRunning);
    }

    [Fact]
    public void RestartedRace_ForgetsTheFirstAttempt()
    {
        var game = new GameSimulator().Join("A", "B", "C");
        game.StartRace();
        game.SetAll(State.Racing, 3);
        game["A"].BestLap = 70;
        game.SendTimings();
        game.SendBestLaps();
        game.Leave("C");
        game.SendTimings();
        game.SendTimings(afterSeconds: 11);
        Assert.Equal("A B C(x)", game.Standings);

        game.StartRace();

        Assert.Equal("A B", game.Standings);
        Assert.All(game.Snapshot.Standings, d => Assert.Null(d.BestLap));
    }

    [Fact]
    public void ReturningToTheSameRace_KeepsDriversWhoWereOut()
    {
        var game = new GameSimulator().Join("A", "B", "C");
        game.StartRace();
        game.SetAll(State.Racing, 5);
        game.SendTimings();
        game.Leave("C");
        game.SendTimings();
        game.SendTimings(afterSeconds: 11);

        game.SendSession(SessionType.None);
        game.SendSession(SessionType.Race);
        game.SetAll(State.Racing, 6);
        game.SendTimings(afterSeconds: 40);

        Assert.Equal("A B C(x)", game.Standings);
        Assert.False(game.Snapshot.IsHoldingRace);
    }

    [Fact]
    public void BestLaps_CountFromTheSecondLap_AndOnlyForTheRightSlots()
    {
        var game = new GameSimulator().Join("A", "B");
        game.StartRace();

        // Still from qualifying.
        game["A"].BestLap = 60;
        game.SendBestLaps();
        Assert.Null(game.Snapshot.Standings[0].BestLap);

        game.SetAll(State.Racing, 3);
        (game["A"].BestLap, game["B"].BestLap) = (72, 71);
        game.SendTimings();
        game.SendBestLaps();
        Assert.Equal([72f, 71f], game.Snapshot.Standings.Select(d => d.BestLap));

        // B moves to the slot of A, which the best laps know before the timings do.
        game.Leave("A", sendNames: false);
        game["B"].BestLap = 65;
        game.SendBestLaps();
        Assert.Equal(72, game.Snapshot.Standings.Single(d => d.Name == "A").BestLap);
    }

    [Fact]
    public void QuietGame_IsNotReceiving_ButKeepsTheOrder()
    {
        var game = new GameSimulator().Join("A", "B");
        game.StartRace();

        var later = game.Session.GetSnapshot(game.Now.AddSeconds(6));

        Assert.False(later.IsReceiving);
        Assert.Equal(SessionType.None, later.Session);
        Assert.Empty(later.Drivers);
        Assert.Equal(2, later.Standings.Count);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(5)]
    [InlineData(12)]
    [InlineData(500)]
    public void AnythingElse_IsIgnored(int length)
    {
        var session = new Ams2Session();

        for (byte type = 0; type < 12; type++)
        {
            var packet = new byte[length];
            if (length > 10) packet[10] = type;

            // Of these, only the race and the state of the game fit in 500 bytes. The focused car needs just the start.
            if (type != 0) Assert.Equal(length == 500 && (type == 1 || type == 4), session.Apply(packet, DateTime.UtcNow));
        }

        // Right length, but rubbish inside.
        var random = new Random(1);
        for (var i = 0; i < 2000; i++)
        {
            var packet = new byte[1200];
            random.NextBytes(packet);
            packet[10] = (byte)(i % 9);
            session.Apply(packet, DateTime.UtcNow);
            session.GetSnapshot(DateTime.UtcNow);
        }
    }
}
