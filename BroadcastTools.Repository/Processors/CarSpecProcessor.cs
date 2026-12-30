using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Exceptions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors;

public class CarSpecProcessor(DriverInfoDbContext dbContext) : ICarSpecProcessor
{
    public async Task<List<CarSpecUsage>> GetCarSpecs()
    {
        var carSpecs = await dbContext.Set<DbCarSpec>().Select(c => new CarSpecUsage
        {
            Id = c.Id,
            Name = c.Name,
            Short = c.Abbreviation,
            Color = c.Color,
            Teams = c.Teams!
                .OrderByDescending(t => t.Series.Races.Max(r => r.StartTime))
                .ThenBy(t => t.Name)
                .Select(t => new CarSpecTeam(t.Name, t.Series.ShortName))
                .ToList(),
        }).ToListAsync();

        return [.. carSpecs.OrderBy(c => c.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    public async Task<int> AddCarSpec(CreateCarSpecModel model)
    {
        var carSpec = new DbCarSpec { Name = model.Name, Abbreviation = model.Short, Color = model.Color };

        dbContext.Add(carSpec);
        await dbContext.SaveChangesAsync();

        return carSpec.Id;
    }

    public async Task EditCarSpec(EditCarSpecModel model)
    {
        var carSpec = await dbContext.Set<DbCarSpec>().FindAsync(model.Id)
            ?? throw new InvalidEditModelException($"Car type with id {model.Id} was not found.");

        carSpec.Name = model.Name;
        carSpec.Abbreviation = model.Short;
        carSpec.Color = model.Color;

        await dbContext.SaveChangesAsync();
    }

    public async Task DeleteCarSpec(int id)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync();

        await dbContext.Teams.Where(t => t.CarSpecId == id).ExecuteUpdateAsync(t => t.SetProperty(x => x.CarSpecId, (int?)null));
        await dbContext.Set<DbCarSpec>().Where(c => c.Id == id).ExecuteDeleteAsync();

        await transaction.CommitAsync();
    }
}
