# To-do

In the order we plan to do them.

## Managing data in the app
- [ ] Back up the database automatically before migrating it (do this before the team icons)
- [ ] Create and edit scoring tables, including the fastest lap bonus. Changing a table that is in use changes past standings: warn, or edit a copy
- [ ] Store team icons in the database, with an upload in the team dialog
- [ ] Delete drivers, teams and races, and remove a driver from a series

## Live race state (needed before the AMS2 automation)
- [ ] Keep driver order, DNFs and fastest lap on the server, so refreshing the control page doesn't lose them
- [ ] Keep what is on air on the server too: show it on the control page, and restore it when an overlay reloads

## AMS2 automation (UDP)
- [ ] In-game name per driver, and a way to link unknown names during a session
- [ ] UDP listener running in the background of the app
- [ ] Replay mode for recorded packets, for testing without the game
- [ ] Fill in driver order, DNFs and fastest lap, with a switch between automatic and manual. Submitting results stays manual
