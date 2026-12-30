# To-do

In the order we plan to do them.

## Live race state
- [ ] Keep an order made by hand, DNFs and fastest lap on the server, so refreshing the control page doesn't lose them (already the case for the order that comes from the game)
- [x] Show what is on air on the control page, as reported by the displays
- [ ] Restore what is on air when an overlay reloads

## AMS2 automation (UDP)
- [x] In-game name per driver, and a way to link unknown names during a session
- [x] UDP listener running in the background of the app
- [x] Replay mode for recorded packets, for testing without the game
- [x] Fill in driver order, DNFs and fastest lap, with a switch between automatic and manual. Submitting results stays manual
- [ ] Try it during a live session

In the game, set Options > System > UDP Protocol Version to "Project CARS 2" and UDP Frequency above 0. The port is in `appsettings.json` (5606, as in the game).

To play a recording (a folder with one `result-<number>.txt` per packet) instead of listening to the game:

```
dotnet run --project BroadcastTools.RaceInfo -- --Ams2:ReplayFolder=F:/_AMS2_UDP_Data --Ams2:ReplaySpeed=10
```

`--Ams2:ReplayFrom=<number>` starts further into it. Drivers and results are saved in the normal database during a replay too.
