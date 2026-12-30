using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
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

        [Inject] private IResultProcessor ResultProcessor { get; set; } = default!;
        
        [Inject] private IRaceProcessor _raceProcessor { get; set; }
        
        [Inject] private IScoringTableProcessor ScoringTableProcessor { get; set; }
        
        public string Title { get; set; }
        
        public int? RoundNumber { get; set; }
        
        public int? Laps { get; set; }
        
        public string? FlagCode { get; set; }

        public DateTime? StartingDate { get; set; }
        
        public TimeOnly? StartingTime { get; set; }

        private List<ScoringTableSummaryResult> _scoringTables = [];
        private int? _scoringTableId;

        protected override async Task OnInitializedAsync()
        {
            _scoringTables = await ScoringTableProcessor.GetScoringTables();

            if (RaceId == null)
            {
                await ContinueCalendar();
                return;
            }

            var raceInfo = await _raceProcessor.GetRace(RaceId.Value);

            Title = raceInfo.Title;
            RoundNumber = raceInfo.RoundNumber;
            Laps = raceInfo.Laps;
            FlagCode = raceInfo.FlagCode;
            StartingDate = raceInfo.StartTime?.Date;
            StartingTime = raceInfo.StartTime == null ? null : TimeOnly.FromDateTime(raceInfo.StartTime.Value);
            _scoringTableId = raceInfo.ScoringTable?.Id;
        }

        /// <summary>A new race usually starts at the same time as the one before, with the same points.</summary>
        private async Task ContinueCalendar()
        {
            var lastRace = (await _seriesProcessor.GetSerieAsync(SeriesId))!.Races.LastOrDefault();

            RoundNumber = (lastRace?.RoundNumber ?? 0) + 1;
            StartingTime = lastRace?.StartTime == null ? null : TimeOnly.FromDateTime(lastRace.StartTime.Value);
            _scoringTableId = lastRace?.ScoringTable?.Id;
        }

        private async Task Submit()
        {
            var startTime = StartingDate?.Date + (StartingTime?.ToTimeSpan() ?? TimeSpan.Zero);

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
                    ScoringTableId = _scoringTableId,
                    StartTime = startTime,
                };

                await _seriesProcessor.EditRace(editModel);
            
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
                ScoringTableId = _scoringTableId,
                StartTime = startTime,
            };

            await _seriesProcessor.AddRace(createModel);
            
            MudDialog?.Close();
        }

        private async Task Delete()
        {
            var results = await ResultProcessor.CountResults(raceId: RaceId);
            var consequences = results == 0
                ? "This race has no results yet. This can't be undone."
                : $"This also deletes its {results} result(s), which changes the standings. This can't be undone.";

            if (!await DialogService.ConfirmLoss($"Delete {Title}?", consequences)) return;

            await _seriesProcessor.DeleteRace(RaceId!.Value);
            MudDialog?.Close();
        }
    }
}
