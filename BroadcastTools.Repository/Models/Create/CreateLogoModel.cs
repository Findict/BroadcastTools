namespace BroadcastTools.Repository.Models.Create;

public class CreateLogoModel
{
    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>A PNG image.</summary>
    public required byte[] Image { get; set; }
}
