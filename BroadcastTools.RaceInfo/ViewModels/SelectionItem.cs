using Microsoft.AspNetCore.Components;

namespace BroadcastTools.RaceInfo.ViewModels;

/// <summary>Something to choose, with whatever helps to recognise it.</summary>
public record SelectionItem<T>(T Value, string Title)
{
    public string? Subtitle { get; init; }

    /// <summary>A short text in front, such as a round number.</summary>
    public string? Badge { get; init; }

    public string? FlagCode { get; init; }

    /// <summary>The colour of a team.</summary>
    public string? Color { get; init; }

    public string? LogoUrl { get; init; }

    public string? Icon { get; init; }

    /// <summary>Drawn in front, for anything the others don't cover.</summary>
    public RenderFragment? Mark { get; init; }

    /// <summary>A short remark at the end, such as "Next".</summary>
    public string? Note { get; init; }

    /// <summary>Items with the same group are shown together, in the order of the list.</summary>
    public string? Group { get; init; }

    /// <summary>Not shown, but found when searching.</summary>
    public string? Keywords { get; init; }

    public bool Matches(string search) =>
        new[] { Title, Subtitle, Badge, Keywords }.Any(t => t?.Contains(search, StringComparison.CurrentCultureIgnoreCase) == true);
}
