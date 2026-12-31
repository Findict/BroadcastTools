using System.Linq.Expressions;
using System.Security.Cryptography;
using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Contexts.Models;
using BroadcastTools.Repository.Exceptions;
using BroadcastTools.Repository.Models.Create;
using BroadcastTools.Repository.Models.Edit;
using BroadcastTools.Repository.Models.Output;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Processors;

public class LogoProcessor(DriverInfoDbContext dbContext) : ILogoProcessor
{
    private static readonly Expression<Func<DbLogo, Logo>> _toLogo = l => new Logo
    {
        Id = l.Id,
        Name = l.Name,
        Description = l.Description,
        Version = l.Version,
        Teams = l.Teams!
            .OrderByDescending(t => t.Series.Races.Max(r => r.StartTime))
            .Select(t => new LogoTeam { Name = t.Name, Series = t.Series.ShortName, Color = t.Color })
            .ToList(),
        Series = l.Series!.OrderByDescending(s => s.Races.Max(r => r.StartTime)).Select(s => s.ShortName ?? s.Title).ToList(),
    };

    public async Task<List<Logo>> GetLogos()
    {
        var logos = await dbContext.Logos.Select(_toLogo).ToListAsync();

        return [.. logos.OrderBy(l => l.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    public async Task<byte[]?> GetImage(int id) =>
        await dbContext.Logos.Where(l => l.Id == id).Select(l => l.Image!.Data).FirstOrDefaultAsync();

    public async Task<Logo?> FindByImage(byte[] image)
    {
        var version = GetVersion(image);

        return await dbContext.Logos.Where(l => l.Version == version).Select(_toLogo).FirstOrDefaultAsync();
    }

    public async Task<int> AddLogo(CreateLogoModel model)
    {
        var logo = new DbLogo
        {
            Name = model.Name,
            Description = model.Description,
            Version = GetVersion(model.Image),
            Image = new DbLogoImage { Data = model.Image },
        };

        dbContext.Logos.Add(logo);
        await dbContext.SaveChangesAsync();

        return logo.Id;
    }

    public async Task EditLogo(EditLogoModel model)
    {
        var logo = await dbContext.Logos.Include(l => l.Image).FirstOrDefaultAsync(l => l.Id == model.Id)
            ?? throw new InvalidEditModelException($"Logo with id {model.Id} was not found.");

        logo.Name = model.Name;
        logo.Description = model.Description;

        if (model.Image != null)
        {
            logo.Version = GetVersion(model.Image);
            logo.Image!.Data = model.Image;
        }

        await dbContext.SaveChangesAsync();
    }

    public async Task SetForAllSeries(int id) =>
        await dbContext.Series.Where(s => s.LogoId == null).ExecuteUpdateAsync(s => s.SetProperty(x => x.LogoId, id));

    public async Task DeleteLogo(int id)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync();

        await dbContext.Teams.Where(t => t.LogoId == id).ExecuteUpdateAsync(t => t.SetProperty(x => x.LogoId, (int?)null));
        await dbContext.Series.Where(s => s.LogoId == id).ExecuteUpdateAsync(s => s.SetProperty(x => x.LogoId, (int?)null));
        await dbContext.Database.ExecuteSqlAsync($"DELETE FROM Logos WHERE Id = {id}");

        await transaction.CommitAsync();
    }

    internal static string GetVersion(byte[] image) => Convert.ToHexString(SHA256.HashData(image))[..12];
}
