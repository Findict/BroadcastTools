using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;

namespace BroadcastTools.Repository.Processors.Interfaces;

public interface ILogoProcessor
{
    Task<List<Logo>> GetLogos();

    /// <summary>Returns the logo as a PNG, WebP or JPEG image.</summary>
    Task<byte[]?> GetImage(int id);

    /// <summary>Returns the logo that already has exactly this image. Every image is stored only once.</summary>
    Task<Logo?> FindByImage(byte[] image);

    /// <returns>The id of the new logo.</returns>
    Task<int> AddLogo(CreateLogoModel model);

    /// <summary>Changes a logo for every team and series that uses it.</summary>
    Task EditLogo(EditLogoModel model);

    /// <summary>Gives every series without a logo this one.</summary>
    Task SetForAllSeries(int id);

    /// <summary>Deletes a logo. The teams and series that use it are left without one.</summary>
    Task DeleteLogo(int id);
}
