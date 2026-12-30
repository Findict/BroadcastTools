using System.IO.MemoryMappedFiles;
using System.Text;

namespace BroadcastTools.Ams2;

/// <summary>
/// Reads what the game shares with other programs on the same computer. Only used for the tyres of the car on camera,
/// as those are often missing from the UDP packets. The layout is in the folder of the game, under Support/SharedMemory.
/// </summary>
public static class SharedMemory
{
    public const string GameMapName = "$pcars2$";

    internal const int Size = 20700;
    internal const int VersionOffset = 0;
    internal const int ViewedCarOffset = 20;
    internal const int CarsOffset = 28;
    internal const int CarLength = 100;
    internal const int CarNameOffset = 1;
    internal const int SequenceOffset = 7320;
    internal const int CompoundOffset = 19388;

    private const int OldestVersion = 14;
    private const int MaxCars = 64;
    private const int NameLength = 64;
    private const int CompoundLength = 40;
    private const int Tyres = 4;

    /// <returns>The driver on camera and the name of their tyres. Null when the game isn't running or doesn't tell.</returns>
    public static (string Driver, string Tyre)? ReadTyre(string mapName = GameMapName)
    {
        if (!OperatingSystem.IsWindows()) return null;

        try
        {
            using var map = MemoryMappedFile.OpenExisting(mapName, MemoryMappedFileRights.Read);
            using var view = map.CreateViewAccessor(0, Size, MemoryMappedFileAccess.Read);

            // Odd while the game is writing.
            var sequence = view.ReadUInt32(SequenceOffset);
            var car = view.ReadInt32(ViewedCarOffset);

            if (sequence % 2 != 0 || view.ReadUInt32(VersionOffset) < OldestVersion || car is < 0 or >= MaxCars) return null;

            var driver = ReadText(view, CarsOffset + car * CarLength + CarNameOffset, NameLength);
            var tyre = Enumerable.Range(0, Tyres).Select(i => ReadText(view, CompoundOffset + i * CompoundLength, CompoundLength)).FirstOrDefault(t => t != "");

            return driver == "" || tyre == null || view.ReadUInt32(SequenceOffset) != sequence ? null : (driver, tyre);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException)
        {
            // Usually because the game isn't running.
            return null;
        }
    }

    private static string ReadText(MemoryMappedViewAccessor view, int offset, int length)
    {
        var data = new byte[length];
        view.ReadArray(offset, data, 0, length);

        return Packets.ReadText(data);
    }
}
