# Website feature ideas

A temporary list: remove this file when everything on it is done or has moved somewhere else.

## Articles (first)
- [ ] Editors and admins can write, change and publish articles
- [ ] Show the newest ones on the home page

To decide: whether an article can be linked to a race, season or driver, and whether it can have pictures.

## Race reports by drivers
- [ ] Drivers can write a report of a race from their own perspective
- [ ] Show the reports on the page of that race, and on the page of the driver

To decide: whether this needs a confirmed driver profile, and whether an editor approves a report before it is online. It could be a kind of article, so keep it in mind when building those.

## Driver of the day
- [ ] **Before building anything: ask Domschka for opinions and ideas**
- [ ] An editor or admin nominates a number of drivers after a race
- [ ] That opens a vote by itself, which closes after a few days (maybe a number of days we can choose)
- [ ] Voting needs signing in, with one vote per person
- [ ] Show the winner on the page of the race, and count the awards on the page of the driver

To decide: whether the votes so far are visible while the vote is open, and whether drivers can vote for themselves.

## Steward reports and penalties
Admins add steward reports to a race, one per incident.

- [ ] A report has:
  - the drivers involved, each with their penalty as text, if any (32 characters at most)
  - for each of them, the number of positions they drop in this race, filled in by hand because there are no finishing times
  - a video of the incident (YouTube link)
  - a description of the incident
  - a verdict
- [ ] A report can be saved first and published later. The dropped positions count as soon as it is published
- [ ] Show penalties in the results of the race:
  - one penalty: its text, as a link to the report
  - more than one: "2 penalties", which opens a list of them, each with a link to its report
- [ ] A part "Steward reports" under each race, with all published reports of that race

How to apply the dropped positions, so that changing a report stays safe:
- Leave `results.position` as it was on track, and work out the final positions from the published reports in `shared/standings.ts`. Changing, unpublishing or deleting a report then corrects everything by itself, and nothing is applied twice.
- Changing the stored positions instead would go wrong: saving results and publishing from the broadcasting app both replace all results of a race, and with them the penalties.
- The standings, records, driver pages, driver cards and link previews should all use the final positions. Raise `data_version` with every change of a published report.
- The broadcasting app works out its own standings, so it needs the penalties too ("Get data from website"). Otherwise it shows other numbers than the site.
- A row in the results is already one big link to the driver, so the link to a report needs its own place in it.
- Test at least: two penalties for one driver, penalties for drivers next to each other, more positions than there are places left, and changing or unpublishing a report.

To decide:
- Whether a race can show that a driver is under investigation, before there is a verdict (the idea this started with).
- What happens with a penalty that would drop someone behind the drivers who did not finish.
- In which order penalties count when several drivers in a race have one.
- Whether editors can write reports too, or only admins.

## Discord bot
- [ ] A bot that can post in a channel and send messages to drivers
- [ ] Drivers choose on the website what they want to hear about, such as race results. Nothing is sent to someone who didn't ask for it

To decide: which other updates there are (a new article, an open vote, a steward report, the next race), and which of them go to a channel.
