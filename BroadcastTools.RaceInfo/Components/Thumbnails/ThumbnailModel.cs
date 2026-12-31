namespace BroadcastTools.RaceInfo.Components.Thumbnails;

/// <summary>Everything a thumbnail template can show.</summary>
public record ThumbnailModel
{
    public string? SeriesTitle { get; init; }

    /// <summary>The logo of the series.</summary>
    public string? LogoUrl { get; init; }

    public string? RaceTitle { get; init; }

    public int? RoundNumber { get; init; }

    public string? FlagCode { get; init; }

    public string? FlagUrl => string.IsNullOrEmpty(FlagCode) ? null : $"flags/4x3/{FlagCode.ToLowerInvariant()}.svg";
}
