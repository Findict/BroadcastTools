using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views
{
    public partial class EditSeriesRaceDialog
    {
        [CascadingParameter]
        private IMudDialogInstance? MudDialog { get; set; }
        
        [Parameter] public int SeriesId { get; set; }
        
        [Parameter] public int? RaceId { get; set; }
        
        [Inject] private ISeriesProcessor _seriesProcessor { get; set; }
        
        [Inject] private IRaceProcessor _raceProcessor { get; set; }
        
        [Inject] private IScoringTableProcessor ScoringTableProcessor { get; set; }
        
        public string Title { get; set; }
        
        public int? RoundNumber { get; set; }
        
        public int? Laps { get; set; }
        
        public string? FlagCode { get; set; }

        public DateTime? StartingDate { get; set; }
        
        public TimeSpan? StartingTime { get; set; }
        
        public List<SelectionDialogViewModel> ScoringTables { get; set; } = new();

        public SelectionDialogViewModel SelectedScoringTable { get; set; } = new();

        protected override async Task OnInitializedAsync()
        {
            ScoringTables = (await ScoringTableProcessor.GetScoringTables()).Select(s => new SelectionDialogViewModel()
            {
                DisplayValue = s.Name,
                Key = s.Id
            }).ToList();
            
            if (RaceId != null)
            {
                var raceInfo = await _raceProcessor.GetRace(RaceId.Value);
                
                SelectedScoringTable = ScoringTables.FirstOrDefault(d => d.Key == raceInfo.ScoringTable?.Id);
                
                Title = raceInfo.Title;        
                RoundNumber = raceInfo.RoundNumber;
                Laps = raceInfo.Laps;
                FlagCode =  raceInfo.FlagCode;
                StartingDate = raceInfo.StartTime?.Date;
                StartingTime = raceInfo.StartTime?.TimeOfDay;
            }
            
            await base.OnInitializedAsync();
        }

        private async Task Submit()
        {
            DateTime? calculatedStartingTime = null;

            if (StartingDate.HasValue)
            {
                calculatedStartingTime = StartingDate.Value;

                if (StartingTime.HasValue)
                {
                    calculatedStartingTime += StartingTime.Value;
                }
            }

            if (RaceId != null)
            {
                var editModel = new EditSeriesRaceModel
                {
                    SeriesId = SeriesId,
                    RaceId = RaceId.Value,
                    Title = Title,
                    RoundNumber = RoundNumber, 
                    Laps = Laps,
                    FlagCode = FlagCode,
                    ScoringTableId = SelectedScoringTable?.Key,
                    StartTime = calculatedStartingTime,
                };

                var editSuccess = await _seriesProcessor.EditRace(editModel);
            
                MudDialog?.Close();
                return;
            }
            
            var createModel = new CreateSeriesRaceModel
            {
                SeriesId = SeriesId,
                Title = Title,
                RoundNumber = RoundNumber, 
                Laps = Laps,
                FlagCode = FlagCode,
                ScoringTableId = SelectedScoringTable?.Key,
                StartTime = calculatedStartingTime,
            };

            var success = await _seriesProcessor.AddRace(createModel);
            
            MudDialog?.Close();
        }

        private void Cancel() => MudDialog?.Cancel();
    }
}
