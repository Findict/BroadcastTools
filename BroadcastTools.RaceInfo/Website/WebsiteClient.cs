using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;
using BroadcastTools.Repository.Models.Import;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Options;

namespace BroadcastTools.RaceInfo.Website;

/// <summary>
/// Talks to the website in the name of the editor who made the connection code there. The website checks with every
/// request whether they may still change things.
/// </summary>
public class WebsiteClient
{
    private readonly HttpClient _http;
    private readonly SettingsStore _settings;
    private readonly IDataProtector _protector;
    private readonly Uri? _defaultAddress;

    public WebsiteClient(HttpClient http, SettingsStore settings, IDataProtectionProvider protection, IOptions<WebsiteOptions> options)
    {
        _http = http;
        _http.Timeout = TimeSpan.FromSeconds(30);
        _settings = settings;
        _defaultAddress = options.Value.Api;
        // The code is like a password, so it isn't stored in a readable way.
        _protector = protection.CreateProtector("Website");
    }

    /// <summary>Whether there is a code. The website may still refuse it.</summary>
    public bool IsConnected => GetCode() != null;

    /// <summary>Remembers a code, once the website accepted it.</summary>
    public async Task<WebsiteAccount> Connect(string text)
    {
        var code = ConnectionCode.Parse(text) ?? throw new WebsiteException("This is not a connection code. Copy the whole code from the website.");
        var account = await Send<WebsiteAccount>(code, HttpMethod.Get, null);

        _settings.WebsiteCode = _protector.Protect(code.ToString());

        return account;
    }

    public void Disconnect() => _settings.WebsiteCode = null;

    public Task<WebsiteAccount> GetAccount() => Send<WebsiteAccount>(RequireCode(), HttpMethod.Get, null);

    /// <summary>Tells what is different on the website, and saves that when the upload has a version.</summary>
    public Task<PublishResult> Publish(SeasonUpload season) => Send<PublishResult>(RequireCode(), HttpMethod.Post, season);

    /// <summary>Everything on the website. Anyone may see it, so this also works without a connection code.</summary>
    public async Task<WebsiteLeague> GetLeague()
    {
        var league = await Get("/api/league", content => content.ReadFromJsonAsync<WebsiteLeague>());

        return league is { IsComplete: true } ? league : throw new WebsiteException("The website has no seasons, or gave an answer that this app doesn't understand.");
    }

    public Task<byte[]> GetLogo(string version) => Get($"/api/logos/{Uri.EscapeDataString(version)}", content => content.ReadAsByteArrayAsync());

    private Uri GetAddress() => GetCode()?.Address ?? _defaultAddress ?? throw new WebsiteException("This app doesn't know the address of the website. Connect it first.");

    private ConnectionCode RequireCode() => GetCode() ?? throw new WebsiteException("This app is not connected to the website.", isRefused: true);

    private ConnectionCode? GetCode()
    {
        if (_settings.WebsiteCode is not { } stored) return null;

        try
        {
            return ConnectionCode.Parse(_protector.Unprotect(stored));
        }
        catch (CryptographicException)
        {
            // Copied from another computer or user, which can't read it.
            return null;
        }
    }

    private Task<T> Get<T>(string path, Func<HttpContent, Task<T>> read) => Send(new HttpRequestMessage(HttpMethod.Get, new Uri(GetAddress(), path)), read);

    private Task<T> Send<T>(ConnectionCode code, HttpMethod method, object? body)
    {
        var request = new HttpRequestMessage(method, new Uri(code.Address, "/api/publish"));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", code.Key);
        if (body != null) request.Content = JsonContent.Create(body, body.GetType());

        return Send(request, async content => await content.ReadFromJsonAsync<T>() ?? throw new JsonException());
    }

    private async Task<T> Send<T>(HttpRequestMessage message, Func<HttpContent, Task<T>> read)
    {
        using var request = message;

        try
        {
            using var response = await _http.SendAsync(request);

            if (response.IsSuccessStatusCode) return await read(response.Content);

            throw response.StatusCode switch
            {
                HttpStatusCode.Unauthorized => new WebsiteException("The website doesn't know this code any more. Make a new one there.", isRefused: true),
                HttpStatusCode.Forbidden => new WebsiteException("You are not an editor on the website any more, so you can't publish. An admin can change that.", isRefused: true),
                _ => new WebsiteException(await GetError(response)),
            };
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            throw new WebsiteException("The website can't be reached. Check your internet connection and try again.");
        }
        catch (JsonException)
        {
            throw new WebsiteException("The website gave an answer that this app doesn't understand.");
        }
    }

    private static async Task<string> GetError(HttpResponseMessage response)
    {
        const string unknown = "Something went wrong on the website. Please try again.";

        try
        {
            return (await response.Content.ReadFromJsonAsync<ErrorResponse>())?.Error ?? unknown;
        }
        catch (JsonException)
        {
            return unknown;
        }
    }

    private record ErrorResponse(string? Error);
}

public class WebsiteOptions
{
    /// <summary>The address of the website's API, for as long as there is no connection code that has one.</summary>
    public Uri? Api { get; set; }
}

/// <summary>The address of the website's API and a key, in one text: "https://address/#key".</summary>
public record ConnectionCode(Uri Address, string Key)
{
    public static ConnectionCode? Parse(string? text)
    {
        if (!Uri.TryCreate(text?.Trim(), UriKind.Absolute, out var uri)) return null;

        // The key may never travel in a readable way. On this computer it doesn't leave the building.
        var isSafe = uri.Scheme == Uri.UriSchemeHttps || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback);
        var key = uri.Fragment.TrimStart('#');

        return isSafe && key.Length == 43 && key.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_')
            ? new ConnectionCode(new Uri(uri.GetLeftPart(UriPartial.Authority)), key)
            : null;
    }

    public override string ToString() => $"{Address}#{Key}";
}

/// <param name="Name">Who made the connection code.</param>
public record WebsiteAccount(string Name, string SiteUrl);

/// <param name="Kept">What is only on the website. Publishing never deletes, so it stays.</param>
/// <param name="Url">The page of the season.</param>
/// <param name="MissingLogos">The logos of which the image has to be sent along.</param>
public record PublishResult(int Version, List<PublishedChange> Changes, List<PublishedChange> Kept, string? Url, List<int> MissingLogos);

public record PublishedChange(string Title, List<string> Lines);

/// <summary>Something that is worth telling the user as it is.</summary>
public class WebsiteException(string message, bool isRefused = false) : Exception(message)
{
    /// <summary>Only a new connection code can solve this.</summary>
    public bool IsRefused { get; } = isRefused;
}
