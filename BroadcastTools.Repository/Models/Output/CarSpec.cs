using BroadcastTools.Repository.Contexts.Models;

namespace BroadcastTools.Repository.Models.Output;

/// <summary>A car model of the game. Some teams have one of their own, which drives differently.</summary>
public class CarSpec
{
    public CarSpec() { }
    
    internal CarSpec(DbCarSpec dbCarSpec)
    {
        Id = dbCarSpec.Id;
        Name = dbCarSpec.Name;
        Color = dbCarSpec.Color;
        Short = dbCarSpec.Abbreviation;
    }

    public int Id { get; set; }

    public string? Name { get; set; }

    public string? Color { get; set; }

    /// <summary>The letter shown in the graphics.</summary>
    public string? Short { get; set; }
}