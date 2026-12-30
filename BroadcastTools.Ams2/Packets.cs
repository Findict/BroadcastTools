using System.Buffers.Binary;
using System.Text;

namespace BroadcastTools.Ams2;

public enum SessionType
{
    None = 0,
    Practice = 1,
    Test = 2,
    Qualifying = 3,
    FormationLap = 4,
    Race = 5,
    TimeAttack = 6,
}

internal enum PacketType : byte
{
    Telemetry = 0,
    Race = 1,
    Participants = 2,
    Timings = 3,
    GameState = 4,
    TimeStats = 7,
}

internal enum RaceState
{
    Invalid = 0,
    NotStarted = 1,
    Racing = 2,
    Finished = 3,
    Disqualified = 4,
    Retired = 5,
    DidNotFinish = 6,
}

internal enum PitMode
{
    None = 0,
    DrivingIn = 1,
    InBox = 2,
    DrivingOut = 3,
    InGarage = 4,
    LeavingGarage = 5,
}

/// <param name="Index">
/// Identifies the player within the lobby. Not unique: the safety car has the same one as the host.
/// </param>
internal readonly record struct SlotName(int Slot, ushort Index, string Name);

internal readonly record struct SlotTiming(int Slot, ushort Index, bool IsActive, bool IsHuman, int Position, int Lap, PitMode PitMode, RaceState State);

/// <summary>
/// Reads the "Project CARS 2" UDP packets that Automobilista 2 sends. The game gives every car a slot; the data about
/// a car is spread over several packets, which only have that slot in common.
/// </summary>
internal static class Packets
{
    public const int NamesPerPacket = 16;
    public const int Slots = 32;

    private const int HeaderLength = 12;
    private const int NameLength = 64;
    private const int TimingLength = 32;
    private const int StatsLength = 32;
    private const int CompoundOffset = 378;
    private const int CompoundLength = 40;
    private const int Tyres = 4;

    /// <summary>Null when this is not a complete packet of a type we use.</summary>
    public static PacketType? GetType(ReadOnlySpan<byte> packet)
    {
        if (packet.Length < HeaderLength) return null;

        var type = (PacketType)packet[10];
        var expectedLength = type switch
        {
            PacketType.Telemetry => HeaderLength + 1,
            PacketType.Race => 308,
            PacketType.Participants => 1136,
            PacketType.Timings => 1063,
            PacketType.GameState => 24,
            PacketType.TimeStats => 1040,
            _ => int.MaxValue,
        };

        return packet.Length >= expectedLength ? type : null;
    }

    /// <summary>The slot of the car the camera follows, or -1.</summary>
    public static int ReadFocusedSlot(ReadOnlySpan<byte> packet) => (sbyte)packet[12];

    /// <summary>
    /// The name of the tyres on the car the camera follows. Null when the game doesn't tell, which is often the case for
    /// cars that are driven on another computer.
    /// </summary>
    public static string? ReadFocusedTyre(ReadOnlySpan<byte> packet)
    {
        for (var offset = CompoundOffset; offset < CompoundOffset + Tyres * CompoundLength && packet.Length >= offset + CompoundLength; offset += CompoundLength)
        {
            if (ReadText(packet.Slice(offset, CompoundLength)) is { Length: > 0 } name) return name;
        }

        return null;
    }

    public static SessionType ReadSession(ReadOnlySpan<byte> packet) => (SessionType)(packet[14] >> 4);

    /// <summary>The track, and the number of laps for races that are not run on time.</summary>
    public static (string Track, int? Laps) ReadRace(ReadOnlySpan<byte> packet)
    {
        var location = ReadText(packet.Slice(176, NameLength));
        var layout = ReadText(packet.Slice(240, NameLength));
        var length = BinaryPrimitives.ReadUInt16LittleEndian(packet[304..]);
        var isTimed = (length & 0x8000) != 0;

        return (layout == "" || layout == location ? location : $"{location} {layout}", isTimed || length == 0 ? null : length);
    }

    public static List<SlotName> ReadNames(ReadOnlySpan<byte> packet)
    {
        // Counts from 1 when there are more drivers than fit in one packet.
        var firstSlot = Math.Max(packet[8] - 1, 0) * NamesPerPacket;
        var names = new List<SlotName>(NamesPerPacket);

        for (var i = 0; i < NamesPerPacket; i++)
        {
            names.Add(new SlotName(
                firstSlot + i,
                BinaryPrimitives.ReadUInt16LittleEndian(packet[(1104 + i * 2)..]),
                ReadText(packet.Slice(16 + i * NameLength, NameLength))));
        }

        return names;
    }

    /// <summary>Changes whenever drivers are given other slots. Timings and best laps only belong together when it is the same.</summary>
    public static uint ReadSlotVersion(ReadOnlySpan<byte> packet) =>
        BinaryPrimitives.ReadUInt32LittleEndian(packet[((PacketType)packet[10] == PacketType.Timings ? 13 : 12)..]);

    /// <summary>Seconds left, or for a race over a number of laps: -1 minus the laps left.</summary>
    public static float ReadTimeRemaining(ReadOnlySpan<byte> packet) => BinaryPrimitives.ReadSingleLittleEndian(packet[17..]);

    public static List<SlotTiming> ReadTimings(ReadOnlySpan<byte> packet)
    {
        var timings = new List<SlotTiming>(Slots);

        for (var slot = 0; slot < Slots; slot++)
        {
            var data = packet.Slice(33 + slot * TimingLength, TimingLength);

            timings.Add(new SlotTiming(
                slot,
                BinaryPrimitives.ReadUInt16LittleEndian(data[30..]),
                IsActive: (data[14] & 0x80) != 0,
                IsHuman: (BinaryPrimitives.ReadUInt16LittleEndian(data[18..]) & 0x8000) != 0,
                Position: data[14] & 0x7F,
                Lap: data[21],
                (PitMode)(data[17] & 0x07),
                (RaceState)(data[20] & 0x07)));
        }

        return timings;
    }

    /// <summary>The best lap per slot in seconds, null without a lap time.</summary>
    public static float?[] ReadBestLaps(ReadOnlySpan<byte> packet)
    {
        var bestLaps = new float?[Slots];

        for (var slot = 0; slot < Slots; slot++)
        {
            var time = BinaryPrimitives.ReadSingleLittleEndian(packet[(16 + slot * StatsLength)..]);
            if (time > 0 && float.IsFinite(time)) bestLaps[slot] = time;
        }

        return bestLaps;
    }

    internal static string ReadText(ReadOnlySpan<byte> data)
    {
        var end = data.IndexOf((byte)0);

        return Encoding.UTF8.GetString(end < 0 ? data : data[..end]).Trim();
    }
}
