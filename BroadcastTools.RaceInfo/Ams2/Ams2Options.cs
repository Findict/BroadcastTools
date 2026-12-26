namespace BroadcastTools.RaceInfo.Ams2;

/// <summary>The "Ams2" section of appsettings.json. Can also be given on the command line, like --Ams2:ReplayFolder=...</summary>
public class Ams2Options
{
    public bool Enabled { get; set; } = true;

    /// <summary>The port the game sends to. It can't be changed in the game.</summary>
    public int Port { get; set; } = 5606;

    /// <summary>
    /// Plays recorded packets instead of listening to the game. The folder has a file per packet, named after the
    /// number of the packet: result-1.txt, result-2.txt and so on.
    /// </summary>
    public string? ReplayFolder { get; set; }

    /// <summary>The number of the packet to start with.</summary>
    public int ReplayFrom { get; set; }

    /// <summary>2 plays twice as fast.</summary>
    public double ReplaySpeed { get; set; } = 1;
}
