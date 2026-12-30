using System.Buffers.Binary;
using System.Text;

namespace BroadcastTools.Ams2.Tests;

internal enum State : byte
{
    NotStarted = 1,
    Racing = 2,
    Finished = 3,
    Retired = 5,
}

internal enum Pit : byte
{
    None = 0,
    DrivingIn = 1,
    InBox = 2,
    DrivingOut = 3,
    InGarage = 4,
}

/// <summary>A car in the game. Cars are given a slot in the order in which they are in the list.</summary>
internal class Car(string name, ushort index, bool isHuman = true)
{
    public string Name { get; } = name;
    public ushort Index { get; } = index;
    public bool IsHuman { get; } = isHuman;
    public int Position { get; set; }
    public int Lap { get; set; } = 1;
    public State State { get; set; } = State.NotStarted;
    public Pit Pit { get; set; }
    public float BestLap { get; set; } = -123;
}

/// <summary>Sends an <see cref="Ams2Session"/> the same packets as the game does.</summary>
internal class GameSimulator
{
    private uint _slotVersion = 1;
    private ushort _nextIndex = 1000;

    public Ams2Session Session { get; } = new();

    public DateTime Now { get; private set; } = new(2026, 1, 1, 20, 0, 0, DateTimeKind.Utc);

    public List<Car> Cars { get; } = [];

    public LiveSnapshot Snapshot => Session.GetSnapshot(Now);

    /// <summary>Order, with an x for drivers who are out.</summary>
    public string Standings => string.Join(" ", Snapshot.Standings.Select(d => d.Name + (d.IsDnf ? "(x)" : "")));

    public GameSimulator Join(params string[] names)
    {
        foreach (var name in names)
        {
            Cars.Add(new Car(name, _nextIndex++) { Position = Cars.Count + 1 });
        }

        _slotVersion++;
        SendNames();
        return this;
    }

    public Car this[string name] => Cars.Single(c => c.Name == name);

    /// <summary>Everyone behind moves up a place, in the timings and in the slots.</summary>
    public void Leave(string name, bool sendNames = true)
    {
        var car = this[name];
        Cars.Remove(car);
        foreach (var other in Cars.Where(c => c.Position > car.Position)) other.Position--;
        _slotVersion++;
        if (sendNames) SendNames();
    }

    public void SetOrder(params string[] names)
    {
        foreach (var (i, name) in names.Index()) this[name].Position = i + 1;
    }

    public void SetAll(State state, int lap)
    {
        foreach (var car in Cars) (car.State, car.Lap) = (state, lap);
    }

    /// <summary>A race that is under way.</summary>
    public void StartRace(int laps = 10)
    {
        SendSession(SessionType.Race);
        SendRace("Monza", "Monza", (ushort)laps);
        SetAll(State.NotStarted, 1);
        SendTimings();
        SetAll(State.Racing, 1);
        SendTimings();
    }

    public void SendSession(SessionType session)
    {
        var packet = CreatePacket(4, 24);
        packet[14] = (byte)((byte)session << 4 | 4);
        Send(packet);
    }

    public void SendRace(string location, string layout, ushort length)
    {
        var packet = CreatePacket(1, 308);
        WriteText(packet, 176, location);
        WriteText(packet, 240, layout);
        BinaryPrimitives.WriteUInt16LittleEndian(packet.AsSpan(304), length);
        Send(packet);
    }

    public void SendFocus(int slot, string compound = "")
    {
        var packet = CreatePacket(0, 559);
        packet[12] = (byte)(sbyte)slot;
        WriteText(packet, 378, compound);
        Send(packet);
    }

    public void SendNames()
    {
        for (var part = 0; part == 0 || part * 16 < Cars.Count; part++)
        {
            var packet = CreatePacket(2, 1136);
            packet[8] = (byte)(part + 1);
            BinaryPrimitives.WriteUInt32LittleEndian(packet.AsSpan(12), _slotVersion);

            foreach (var (i, car) in Cars.Skip(part * 16).Take(16).Index())
            {
                WriteText(packet, 16 + i * 64, car.Name);
                BinaryPrimitives.WriteUInt16LittleEndian(packet.AsSpan(1104 + i * 2), car.Index);
            }

            Send(packet);
        }
    }

    public void SendTimings(float timeRemaining = -5, double afterSeconds = 1)
    {
        Now = Now.AddSeconds(afterSeconds);

        var packet = CreatePacket(3, 1063);
        BinaryPrimitives.WriteUInt32LittleEndian(packet.AsSpan(13), _slotVersion);
        BinaryPrimitives.WriteSingleLittleEndian(packet.AsSpan(17), timeRemaining);

        foreach (var (slot, car) in Cars.Index())
        {
            var data = packet.AsSpan(33 + slot * 32, 32);
            data[14] = (byte)(car.Position | 0x80);
            BinaryPrimitives.WriteUInt16LittleEndian(data[18..], (ushort)(car.IsHuman ? 0xFFFF : 1));
            data[17] = (byte)car.Pit;
            data[20] = (byte)car.State;
            data[21] = (byte)car.Lap;
            BinaryPrimitives.WriteUInt16LittleEndian(data[30..], car.Index);
        }

        Send(packet);
    }

    public void Send(string name, Pit pit, int lap)
    {
        (this[name].Pit, this[name].Lap) = (pit, lap);
        SendTimings();
    }

    public void SendBestLaps()
    {
        var packet = CreatePacket(7, 1040);
        BinaryPrimitives.WriteUInt32LittleEndian(packet.AsSpan(12), _slotVersion);

        foreach (var (slot, car) in Cars.Index()) BinaryPrimitives.WriteSingleLittleEndian(packet.AsSpan(16 + slot * 32), car.BestLap);

        Send(packet);
    }

    private void Send(byte[] packet) => Assert.True(Session.Apply(packet, Now));

    private static byte[] CreatePacket(byte type, int length)
    {
        var packet = new byte[length];
        (packet[8], packet[9], packet[10]) = (1, 1, type);
        return packet;
    }

    private static void WriteText(byte[] packet, int offset, string text) => Encoding.UTF8.GetBytes(text, packet.AsSpan(offset, 63));
}
