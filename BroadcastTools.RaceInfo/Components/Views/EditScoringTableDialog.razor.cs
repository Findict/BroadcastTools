using BroadcastTools.RaceInfo.Extensions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components;
using MudBlazor;

namespace BroadcastTools.RaceInfo.Components.Views;

public partial class EditScoringTableDialog
{
    private string? _name;
    private string? _originalName;
    private int _fastestLapPoints;
    private List<int> _points = Enumerable.Repeat(0, 10).ToList();
    private ScoringTableUsage? _usage;

    [CascadingParameter]
    private IMudDialogInstance? MudDialog { get; set; }

    [Parameter] public int? ScoringTableId { get; set; }

    [Inject] private IScoringTableProcessor ScoringTableProcessor { get; set; } = default!;

    [Inject] private IDialogService DialogService { get; set; } = default!;

    private bool IsValid => !string.IsNullOrWhiteSpace(_name);

    protected override async Task OnInitializedAsync()
    {
        if (ScoringTableId == null) return;

        var table = await ScoringTableProcessor.GetScoringTable(ScoringTableId.Value);

        _name = _originalName = table.Name;
        _fastestLapPoints = table.FastestLapPoints;
        _points = Enumerable.Range(1, table.Scorings.Keys.DefaultIfEmpty(0).Max())
            .Select(position => table.Scorings.GetValueOrDefault(position))
            .ToList();
        _usage = await ScoringTableProcessor.GetUsage(ScoringTableId.Value);
    }

    private async Task Save()
    {
        if (ScoringTableId == null)
        {
            await Create(_name!);
            return;
        }

        await ScoringTableProcessor.UpdateScoringTable(new EditScoringTableModel
        {
            Id = ScoringTableId.Value,
            Name = _name!.Trim(),
            FastestLapPoints = _fastestLapPoints,
            Points = _points,
        });
        MudDialog?.Close();
    }

    private async Task Delete()
    {
        if (!await DialogService.ConfirmLoss($"Delete {_originalName}?", "No race uses it. This can't be undone.")) return;

        if (!await ScoringTableProcessor.DeleteScoringTable(ScoringTableId!.Value))
        {
            await DialogService.Tell("Not deleted", "A race uses this scoring table by now.");
        }

        MudDialog?.Close();
    }

    // Races are assigned a table by name, so a copy needs a name of its own.
    private Task SaveAsNew() => Create(_name == _originalName ? $"{_name} (copy)" : _name!);

    private async Task Create(string name)
    {
        await ScoringTableProcessor.CreateScoringTable(new CreateScoringTableModel
        {
            Name = name.Trim(),
            FastestLapPoints = _fastestLapPoints,
            Points = _points,
        });
        MudDialog?.Close();
    }
}
