using BroadcastTools.RaceInfo.Components.Views;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using MudBlazor;
using QuestPDF.Companion;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using Color = QuestPDF.Infrastructure.Color;

namespace BroadcastTools.RaceInfo.Components.Pages;

public partial class ThumbnailGenerator : ComponentBase
{
    private List<Serie> _series = new();
    private int? _fastestLapDriver;
    private Race? _selectedRace;
    private SerieDetails _selectedSerie;
    private byte[] uploadedImage;

    
    [Inject]
    private IDialogService DialogService { get; set; }
    
    [Inject]
    private ISeriesProcessor _seriesProcessor { get; set; }

    [Inject]
    private IJSRuntime JS { get; set; }

    protected override async Task OnInitializedAsync()
    {
        _series = await _seriesProcessor.GetSeriesAsync();
    }

    private async Task SelectSeries()
    {
        var parameters = new DialogParameters<SelectionDialog>
        {
            {
                x => x.Items, 
                _series.Select(s => new SelectionDialogViewModel {Key = s.Id, DisplayValue = s.Title}).ToList()
            }
        };
        
        var dialogReference = await DialogService.ShowAsync<SelectionDialog>("Select series", parameters);

        var result = await dialogReference.Result;

        if (result?.Canceled ?? true) return;

        if (result.Data is int selectedId)
        {
            await OnSerieSelected(selectedId, true);
        }

        await InvokeAsync(StateHasChanged);
    }

    private async Task OnSerieSelected(int selectedId, bool forceRefresh = false)
    {
        _selectedSerie = await _seriesProcessor.GetSerieAsync(selectedId);
        _selectedRace = null;
        
        var nextRace = _selectedSerie.Races
            .OrderBy(r => r.StartTime)
            .FirstOrDefault(r => r.StartTime >= DateTime.Now.AddHours(-12));

        if (nextRace != null)
        {
            _selectedRace = nextRace;
        }
        
        StateHasChanged();
    }

    private async Task SelectRace()
    {
        var parameters = new DialogParameters<SelectionDialog>
        {
            {
                x => x.Items, 
                _selectedSerie.Races.Select(r => new SelectionDialogViewModel { Key = r.Id, DisplayValue = r.Title }).ToList()
            }
        };

        var dialogReference = await DialogService.ShowAsync<SelectionDialog>("Select race", parameters);

        var result = await dialogReference.Result;

        if (result?.Canceled ?? true) return;

        if (result.Data is int selectedId)
        {
            _selectedRace = _selectedSerie.Races.FirstOrDefault(r => r.Id == selectedId);
            var results = _selectedSerie.Participants.SelectMany(p =>
                p.Results.Where(r => r.RaceId == selectedId)
                    .Select(r => new { p.DriverId, r.FastestLap }))
                .ToList();
            
            _fastestLapDriver = results.FirstOrDefault(r => r.FastestLap)?.DriverId;
            
        }

        StateHasChanged();
    }

    private async Task OnGenerateClicked()
    {
        var flagImage = Path.Combine(Environment.CurrentDirectory, $"wwwroot\\flags\\4x3\\{_selectedRace?.FlagCode}.svg");
        
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(1280, 720);
                page.Margin(0);
                page.PageColor(Color.FromRGB(0,0,0));

                page.Background()
                    .Image(uploadedImage)
                    .FitUnproportionally();

                page.Content().Column(col =>
                {
                    col.Item().Height(128).Row(row => 
                    {
                        row.ConstantItem(1280)
                            .Background(Color.FromARGB(100, 0, 0, 0))
                            .PaddingVertical(10)
                            .PaddingLeft(20)
                            .AlignMiddle()
                            .Text(_selectedSerie.Title)
                            .Bold()
                            .FontColor(Color.FromRGB(255, 255, 255))
                            .FontSize(64);
                    });
                    
                    col.Item().Height(336);
                    
                    col.Item()
                        .Height(128)
                        .Width(1280)
                        .AlignBottom()
                        .Row(row => 
                        {
                            row.ConstantItem(256)
                                .Background(Color.FromRGB(217, 195, 0))
                                .Height(256)
                                .AlignMiddle()
                                .AlignCenter()
                                .Text($"{_selectedRace?.RoundNumber}")
                                .FontColor(Color.FromRGB(0, 0, 0))
                                .Bold()
                                .FontSize(150);
                            
                            row.ConstantItem(1024)
                                .Height(96)
                                .AlignBottom()
                                .Background(Color.FromARGB(100, 0, 0, 0))
                                .Row(subrow =>
                                {
                                    subrow.RelativeItem()
                                        .AlignMiddle()
                                        .PaddingVertical(10)
                                        .PaddingLeft(20)
                                        .Text($"{_selectedRace?.Title}")
                                        .FontColor(Color.FromRGB(255, 255, 255))
                                        .FontSize(48);
                        
                                    subrow.AutoItem()
                                        .AlignMiddle()
                                        .Height(60)
                                        .CornerRadius(12)
                                        .Border(4, Color.FromRGB(0, 0, 0))
                                        .Svg(flagImage)
                                        .FitHeight();

                                    subrow.ConstantItem(32);
                                });
                        });
                });
            });
        }); 
        
        // await document.ShowInCompanionAsync();
        
        var settings = new ImageGenerationSettings();
        
        settings.ImageFormat = ImageFormat.Png;
        settings.ImageCompressionQuality = ImageCompressionQuality.Best;
        settings.RasterDpi = 72;
        
        var images = document.GenerateImages(settings);
        
        var imageToDownload = images.FirstOrDefault();
        
        if (imageToDownload is null) return;
        
        var fileStream = new MemoryStream(imageToDownload);
        var fileName = "thumbnail.png";
        
        using var streamRef = new DotNetStreamReference(stream: fileStream);
        
        await JS.InvokeVoidAsync("downloadFileFromStream", fileName, streamRef);
    }

    private async Task OnFileUploaded(InputFileChangeEventArgs arg)
    {
        if (arg.File is not null)
        {
            byte[] buffer = new byte[16 * 1024];
            int read;
            
            await using var fileStream = arg.File.OpenReadStream(arg.File.Size);
            using MemoryStream ms = new MemoryStream();
            
            while ((read = await fileStream.ReadAsync(buffer, 0, buffer.Length)) > 0)
            {
                ms.Write(buffer, 0, read);
            }

            uploadedImage = ms.ToArray();

        }
    }
}