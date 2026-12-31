using System.Text.Json;
using BroadcastTools.Ams2;

namespace BroadcastTools.RaceInfo;

/// <summary>Remembers choices between pages and sessions, in a file next to the database.</summary>
public class SettingsStore
{
    private readonly string _path;
    private readonly ILogger<SettingsStore> _logger;
    private Settings _settings;

    public SettingsStore(string path, ILogger<SettingsStore> logger)
    {
        _path = path;
        _logger = logger;
        _settings = Load();
    }

    /// <summary>The series that was selected last. It may no longer exist.</summary>
    public int? SelectedSeriesId
    {
        get => _settings.SelectedSeriesId;
        set => Save(_settings with { SelectedSeriesId = value });
    }

    /// <summary>Which compound the game means with the name of a tyre, as chosen by the broadcaster.</summary>
    public IReadOnlyDictionary<string, TyreCompound> TyreLinks
    {
        get => _settings.TyreLinks ?? new Dictionary<string, TyreCompound>();
        set => Save(_settings with { TyreLinks = value });
    }

    /// <summary>The connection with the website, protected so only this user on this computer can read it.</summary>
    public string? WebsiteCode
    {
        get => _settings.WebsiteCode;
        set => Save(_settings with { WebsiteCode = value });
    }

    private Settings Load()
    {
        try
        {
            return File.Exists(_path) ? JsonSerializer.Deserialize<Settings>(File.ReadAllText(_path)) ?? new Settings() : new Settings();
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            _logger.LogWarning(e, "Could not read {Path}, starting without remembered settings.", _path);
            return new Settings();
        }
    }

    private void Save(Settings settings)
    {
        _settings = settings;

        try
        {
            File.WriteAllText(_path, JsonSerializer.Serialize(settings));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Not worth interrupting a broadcast for: it is still remembered until the app closes.
            _logger.LogWarning(e, "Could not save settings to {Path}.", _path);
        }
    }

    private record Settings(int? SelectedSeriesId = null, IReadOnlyDictionary<string, TyreCompound>? TyreLinks = null, string? WebsiteCode = null);
}
