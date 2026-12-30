using System.Globalization;
using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.Components.Thumbnails;

/// <summary>
/// Base class for thumbnail templates, which are drawn at exactly 1280x720 pixels.
/// To add one, inherit from this class and add the component to <see cref="All"/>.
/// </summary>
public abstract class ThumbnailTemplate : ComponentBase
{
    public static readonly IReadOnlyDictionary<string, Type> All = new Dictionary<string, Type>
    {
        ["F1 1992"] = typeof(F1_1992_Thumbnail),
        ["F1 2006"] = typeof(F1_2006_Thumbnail),
        ["F1 2012"] = typeof(F1_2012_Thumbnail),
    };

    [Parameter, EditorRequired]
    public ThumbnailModel Model { get; set; } = new();

    /// <summary>Shrinks long texts so they fit on one line, based on the average width of a bold letter compared to its height.</summary>
    protected static string FitFontSize(string? text, int availableWidth, int maxSize, double letterWidth = 0.58)
    {
        var size = string.IsNullOrEmpty(text) ? maxSize : Math.Min(maxSize, availableWidth / (text.Length * letterWidth));

        return $"font-size: {size.ToString("0.#", CultureInfo.InvariantCulture)}px;";
    }
}
