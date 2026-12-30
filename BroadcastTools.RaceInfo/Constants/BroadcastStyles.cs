namespace BroadcastTools.RaceInfo.Constants;

public class BroadcastStyles
{
    public static string F1_1992 = "f1_1992";
    public static string F1_2006 = "f1_2006";
    public static string F1_2012 = "f1_2012";

    /// <summary>The styles to choose from. The key is part of the address of the display.</summary>
    public static readonly IReadOnlyList<(string Key, string Name)> All =
    [
        (F1_1992, "1992"),
        (F1_2006, "2006"),
        (F1_2012, "2012"),
    ];
}