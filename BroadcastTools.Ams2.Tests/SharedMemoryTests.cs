using System.IO.MemoryMappedFiles;
using System.Text;

namespace BroadcastTools.Ams2.Tests;

public class SharedMemoryTests
{
    private readonly string _name = $"test-{Guid.NewGuid():N}";

    private (string, string)? Read(int version = 14, uint sequence = 2, int car = 3, string tyre = "Slick C3")
    {
        if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException();

        using var map = MemoryMappedFile.CreateNew(_name, SharedMemory.Size);
        using var view = map.CreateViewAccessor();
        view.Write(SharedMemory.VersionOffset, version);
        view.Write(SharedMemory.SequenceOffset, sequence);
        view.Write(SharedMemory.ViewedCarOffset, car);
        Write(SharedMemory.CarsOffset + 3 * SharedMemory.CarLength + SharedMemory.CarNameOffset, "Driver");
        Write(SharedMemory.CompoundOffset, tyre);

        return SharedMemory.ReadTyre(_name);

        void Write(int offset, string text) => view.WriteArray(offset, Encoding.UTF8.GetBytes(text), 0, text.Length);
    }

    [Fact]
    public void TyreOfTheCarOnCamera_IsRead() => Assert.Equal(("Driver", "Slick C3"), Read());

    [Fact]
    public void NothingUseful_IsNull()
    {
        Assert.Null(SharedMemory.ReadTyre(_name));
        Assert.Null(Read(tyre: ""));
        Assert.Null(Read(car: -1));
        Assert.Null(Read(car: 64));
        Assert.Null(Read(sequence: 3));
        Assert.Null(Read(version: 5));
    }
}
