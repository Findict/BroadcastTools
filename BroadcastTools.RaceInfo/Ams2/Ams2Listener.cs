using System.Net;
using System.Net.Sockets;
using Microsoft.Extensions.Options;

namespace BroadcastTools.RaceInfo.Ams2;

/// <summary>Receives what Automobilista 2 sends over the network, or plays a recording of it.</summary>
public class Ams2Listener(LiveRace liveRace, IOptions<Ams2Options> options, ILogger<Ams2Listener> logger) : BackgroundService
{
    private const int LargestGapInReplay = 1_000_000;

    // A recording can have large gaps, for example between two evenings. Those are crossed in steps,
    // because looking for every single file keeps the disk busy for a long time.
    private const int GapStep = 100;

    private static readonly TimeSpan _publishInterval = TimeSpan.FromMilliseconds(500);
    private static readonly TimeSpan _retryDelay = TimeSpan.FromSeconds(5);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Enabled) return;

        try
        {
            await Task.WhenAll(
                Publish(stoppingToken),
                string.IsNullOrWhiteSpace(options.Value.ReplayFolder) ? Listen(stoppingToken) : Replay(options.Value.ReplayFolder, stoppingToken));
        }
        catch (IOException e)
        {
            // An exception here would otherwise close the app.
            liveRace.Problem = $"The replay stopped: {e.Message}";
            logger.LogError(e, "The replay stopped.");
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    private async Task Publish(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(_publishInterval);

        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                liveRace.Publish();
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                // The rest of the app has to keep working during a broadcast, whatever the game sends.
                logger.LogError(e, "Could not process the live session.");
            }
        }
    }

    private async Task Listen(CancellationToken stoppingToken)
    {
        while (true)
        {
            try
            {
                using var client = new UdpClient(AddressFamily.InterNetwork);

                // Other apps on this computer may be listening to the game as well.
                client.ExclusiveAddressUse = false;
                client.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
                client.Client.Bind(new IPEndPoint(IPAddress.Any, options.Value.Port));

                liveRace.Problem = null;
                logger.LogInformation("Listening to Automobilista 2 on UDP port {Port}.", options.Value.Port);

                while (true)
                {
                    var packet = await client.ReceiveAsync(stoppingToken);
                    liveRace.Receive(packet.Buffer, DateTime.UtcNow);
                }
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                liveRace.Problem = $"Can't listen on UDP port {options.Value.Port}: {e.Message}";
                logger.LogWarning(e, "Can't listen to Automobilista 2 on UDP port {Port}, trying again.", options.Value.Port);
            }

            await Task.Delay(_retryDelay, stoppingToken);
        }
    }

    private async Task Replay(string folder, CancellationToken stoppingToken)
    {
        liveRace.IsReplay = true;

        if (!Directory.Exists(folder))
        {
            liveRace.Problem = $"The replay folder {folder} doesn't exist.";
            logger.LogError("The replay folder {Folder} doesn't exist.", folder);
            return;
        }

        logger.LogInformation("Replaying Automobilista 2 packets from {Folder}.", folder);

        DateTime? previousTime = null;
        var ahead = TimeSpan.Zero;
        var played = 0;

        // Listing the folder first would take very long: a race is hundreds of thousands of files.
        for (int number = options.Value.ReplayFrom, last = number; number - last < LargestGapInReplay; number++)
        {
            stoppingToken.ThrowIfCancellationRequested();

            var file = new FileInfo(Path.Combine(folder, $"result-{number}.txt"));
            var isInGap = number - last > GapStep;

            if (!file.Exists)
            {
                if (isInGap) number += GapStep - 1;
                continue;
            }

            last = number;

            if (isInGap)
            {
                // The first file after the gap is somewhere in the last step.
                number -= GapStep;
                continue;
            }

            var time = file.LastWriteTimeUtc;

            // Skips the time in which nothing was recorded. Waits are bundled, because very short ones are not accurate.
            var wait = time - (previousTime ?? time);
            ahead += TimeSpan.FromSeconds(Math.Clamp(wait.TotalSeconds, 0, 1)) / Math.Max(options.Value.ReplaySpeed, 0.01);
            previousTime = time;

            if (ahead > TimeSpan.FromMilliseconds(50))
            {
                await Task.Delay(ahead, stoppingToken);
                ahead = TimeSpan.Zero;
            }

            liveRace.Receive(await File.ReadAllBytesAsync(file.FullName, stoppingToken), time);
            played++;
        }

        logger.LogInformation("The replay is over after {Count} packets.", played);
    }
}
