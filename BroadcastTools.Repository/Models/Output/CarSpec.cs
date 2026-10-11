using BroadcastTools.Repository.Contexts.Models;

namespace BroadcastTools.Repository.Models.Output;

public class CarSpec
{
    public CarSpec() { }
    
    internal CarSpec(DbCarSpec dbCarSpec)
    {
        Color = dbCarSpec.Color;
        Short = dbCarSpec.Abbreviation;
    }

    public string Color { get; set; }
    
    public string Short { get; set; }
}