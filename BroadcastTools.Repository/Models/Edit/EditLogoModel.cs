namespace BroadcastTools.Repository.Models.Edit;

public class EditLogoModel
{
    public int Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>A PNG image, or null to keep the current one.</summary>
    public byte[]? Image { get; set; }
}
