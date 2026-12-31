using BroadcastTools.RaceInfo.Ams2;
using BroadcastTools.RaceInfo.Components;
using BroadcastTools.RaceInfo.SignalR;
using BroadcastTools.RaceInfo.SignalR.Hubs;
using BroadcastTools.RaceInfo.ViewModels;
using BroadcastTools.RaceInfo.Website;
using BroadcastTools.Repository.Contexts;
using BroadcastTools.Repository.Processors;
using BroadcastTools.Repository.Processors.Interfaces;
using Microsoft.AspNetCore.Components.Server.Circuits;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using MudBlazor.Services;

namespace BroadcastTools.RaceInfo
{
    public class Program
    {
        private static readonly string _dbPath = "BroadcastingTools\\RaceInfo\\Broadcasting.db";
        private static readonly string _dbPathBase = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData); // Environment.GetEnvironmentVariable("OneDrive"); 

        public static async Task Main(string[] args)
        {
            // Setup db location
            string dbLocation = Path.Combine(_dbPathBase, _dbPath);

            if (!File.Exists(dbLocation))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(dbLocation));

                var file = File.Create(dbLocation);

                file.Close();
            }

            // Start building
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions
            {
                Args = args,
                // A released app has its files next to it, and has to find them no matter what folder it is started from.
                ContentRootPath = Directory.Exists(Path.Combine(AppContext.BaseDirectory, "wwwroot")) ? AppContext.BaseDirectory : null,
            });

            // Add services to the container.
            builder.Services.AddRazorComponents()
                .AddInteractiveServerComponents();

            builder.Services.AddScoped<IDriverProcessor, DriverProcessor>();
            builder.Services.AddScoped<ITeamProcessor, TeamProcessor>();
            builder.Services.AddScoped<ILogoProcessor, LogoProcessor>();
            builder.Services.AddScoped<ICarSpecProcessor, CarSpecProcessor>();
            builder.Services.AddScoped<IRaceProcessor, RaceProcessor>();
            builder.Services.AddScoped<IResultProcessor, ResultProcessor>();
            builder.Services.AddScoped<ISeriesProcessor, SeriesProcessor>();
            builder.Services.AddScoped<IScoringTableProcessor, ScoringTableProcessor>();
            
            builder.Services.AddSingleton<PreloadStore>();
            builder.Services.AddSingleton<DisplayMonitor>();
            builder.Services.AddScoped<BrowserConnection>();
            builder.Services.AddScoped<CircuitHandler>(services => services.GetRequiredService<BrowserConnection>());
            builder.Services.AddSingleton<FlagCatalog>();
            builder.Services.AddSingleton(services => new SettingsStore(
                Path.Combine(Path.GetDirectoryName(dbLocation)!, "Settings.json"),
                services.GetRequiredService<ILogger<SettingsStore>>()));

            // The name, as otherwise a new version in another folder can't read what the previous one stored.
            builder.Services.AddDataProtection().SetApplicationName("BroadcastTools.RaceInfo");
            builder.Services.AddHttpClient<WebsiteClient>();
            builder.Services.Configure<WebsiteOptions>(builder.Configuration.GetSection("Website"));
            builder.Services.AddTransient<SeasonPublisher>();
            builder.Services.AddTransient<WebsiteImport>();
            builder.Services.AddSingleton<DataReplacedNotifier>();

            builder.Services.AddHostedService<DatabaseWarmUp>();

            builder.Services.Configure<Ams2Options>(builder.Configuration.GetSection("Ams2"));
            builder.Services.AddSingleton<LiveRace>();
            builder.Services.AddHostedService<Ams2Listener>();

            builder.Services.AddMudServices();
            builder.Services.AddSignalR(o => { o.MaximumReceiveMessageSize = 102400000; });
            builder.Services.AddDbContext<DriverInfoDbContext>(options => options.UseSqlite($"Data Source={dbLocation};"));

            builder.Services.AddResponseCompression(opts =>
            {
                opts.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(
                    ["application/octet-stream"]);
            });

            var app = builder.Build();
            
            // Configure the HTTP request pipeline.
            if (!app.Environment.IsDevelopment())
            {
                app.UseExceptionHandler("/Error");
                // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
                app.UseHsts();
            }

            // Configure database
            using (var scope = app.Services.CreateScope())
            {
                using var db = scope.ServiceProvider.GetRequiredService<DriverInfoDbContext>();
                var appliedMigrations = DatabaseMigrator.BackUpAndMigrate(db);

                if (TeamLogos.NeedImport(appliedMigrations))
                {
                    await TeamLogos.ImportFiles(
                        scope.ServiceProvider.GetRequiredService<ITeamProcessor>(),
                        scope.ServiceProvider.GetRequiredService<ILogoProcessor>(),
                        app.Environment.WebRootFileProvider);
                }

                if (TeamLogos.NeedSeriesLogo(appliedMigrations))
                {
                    await TeamLogos.SetSeriesLogo(
                        scope.ServiceProvider.GetRequiredService<ISeriesProcessor>(),
                        scope.ServiceProvider.GetRequiredService<ILogoProcessor>(),
                        app.Environment.WebRootFileProvider);
                }
            }

            app.UseStatusCodePagesWithReExecute("/not-found", createScopeForStatusCodePages: true);
            app.UseHttpsRedirection();
            app.UseResponseCompression();
            app.UseStaticFiles();
            app.UseAntiforgery();

            app.MapHub<RaceInfoHub>("/raceinfo");
            app.MapTeamLogos();

            app.MapRazorComponents<App>()
                .AddInteractiveServerRenderMode();

            await app.RunAsync();
        }
    }
}
