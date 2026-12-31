using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views;

public partial class EditLogoDialog
{
    private string? _name;
    private string? _description;
    private string? _imageUrl;
    private byte[]? _newImage;
    private string? _error;

    [CascadingParameter]
    private IMudDialogInstance? MudDialog { get; set; }

    /// <summary>The logo to change, or null for a new one.</summary>
    [Parameter]
    public Logo? Logo { get; set; }

    [Inject]
    private ILogoProcessor LogoProcessor { get; set; } = default!;

    [Inject]
    private IDialogService DialogService { get; set; } = default!;

    private string UsedBy => string.Join(", ", [.. Logo!.Teams.Select(t => $"{t.Name} ({t.Series})"), .. Logo.Series.Select(s => $"the series {s}")]);

    /// <summary>The colours of the teams that use it, or a dark and a light one.</summary>
    private IEnumerable<string> PreviewColors
    {
        get
        {
            var colors = Logo?.Teams.Select(t => t.Color).OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase).Take(5).ToList();

            return colors is { Count: > 0 } ? colors : ["#000000", "#ffffff"];
        }
    }

    /// <returns>The id of the saved logo, or null when nothing was saved.</returns>
    public static async Task<int?> Show(IDialogService dialogService, Logo? logo = null)
    {
        var parameters = new DialogParameters<EditLogoDialog> { { x => x.Logo, logo } };
        var dialogReference = await dialogService.ShowAsync<EditLogoDialog>(
            logo == null ? "New logo" : "Edit logo",
            parameters);

        return (await dialogReference.Result)?.Data as int?;
    }

    protected override void OnInitialized()
    {
        if (Logo == null) return;

        _name = Logo.Name;
        _description = Logo.Description;
        _imageUrl = TeamLogos.GetUrl(Logo.Id, Logo.Version);
    }

    private async Task OnImagePicked(InputFileChangeEventArgs e)
    {
        _error = null;

        if (!e.File.ContentType.StartsWith("image/"))
        {
            _error = "That file is not an image.";
            return;
        }

        try
        {
            // The browser converts any image to a small PNG, which is plenty for the overlays.
            var file = await e.File.RequestImageFileAsync("image/png", 256, 256);
            await using var stream = file.OpenReadStream();
            using var image = new MemoryStream();
            await stream.CopyToAsync(image);

            var data = image.ToArray();

            if (await LogoProcessor.FindByImage(data) is { } existing && existing.Id != Logo?.Id)
            {
                _error = $"This image is already stored as \"{existing.Name}\". Choose that logo instead.";
                return;
            }

            _newImage = data;
            _imageUrl = $"data:image/png;base64,{Convert.ToBase64String(data)}";
        }
        catch (Exception exception) when (exception is IOException or JSException or TaskCanceledException)
        {
            _error = "That image could not be read.";
        }
    }

    private async Task Submit()
    {
        var name = _name!.Trim();
        var description = string.IsNullOrWhiteSpace(_description) ? null : _description.Trim();
        var id = Logo?.Id;

        if (id == null)
        {
            id = await LogoProcessor.AddLogo(new CreateLogoModel { Name = name, Description = description, Image = _newImage! });
        }
        else
        {
            await LogoProcessor.EditLogo(new EditLogoModel { Id = id.Value, Name = name, Description = description, Image = _newImage });
        }

        MudDialog?.Close(DialogResult.Ok(id));
    }

    private async Task Delete()
    {
        var consequences = (Logo!.IsUsed ? $"This will be left without a logo: {UsedBy}. " : "It is not used anywhere. ") + "This can't be undone.";

        if (!await DialogService.ConfirmLoss($"Delete {Logo.Name}?", consequences)) return;

        await LogoProcessor.DeleteLogo(Logo.Id);
        MudDialog?.Cancel();
    }
}
