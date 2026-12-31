# Website feature ideas

A temporary list: remove this file when everything on it is done or has moved somewhere else.

## Permissions (first)
The ideas below need these, so they come before the articles. The permissions stand side by side: none includes another, and someone can have more than one.

| Permission | What it allows |
| --- | --- |
| Steward | What an editor can do now (race results, seasons, teams, drivers and so on), and steward reports |
| Editor | Write, change and publish articles |
| Post updates | For broadcasters: publish from the broadcasting app |
| Admin | All of the above, members and this site, and managing the reports by drivers |

- [x] Replace the one role per member by separate permissions, in the database, the API and **Manage → Members**
- [x] Everyone who is an editor now becomes a steward, with "Post updates" as well, so nobody loses anything

Mind these:
- "Editor" gets another meaning. Every place that asks for `editor` now has to become `steward` or "Post updates" in the same change, or article writers could change results.
- `hasRole` in `shared/league.ts` compares ranks (user < editor < admin), and `users.role` only allows those three. Both have to go.
- Connection codes of the broadcasting app check the permission with every use, so they have to ask for "Post updates".

To decide:
- Whether "Post updates" is indeed about publishing from the broadcasting app, and not about writing news or messages.
- Whether a steward can publish from the app without "Post updates".

## Nationality of drivers
- [x] A driver with a confirmed profile can change their own nationality (the flag) on their **Me** page. No approval needed

Mind this: publishing from the broadcasting app sends the flag of every driver along, so it would undo the change. Names that an admin approved are already protected against that (`has_approved_names`), and this needs the same.

## Articles
- [x] Editors can write, change and publish articles
- [x] Show the newest ones on the home page

An article can be about one season, race or driver, and is then shown on that page too. It can have one picture, at the top.

## Race reports by drivers
- [ ] Everyone with a confirmed driver profile can write a report of a race from their own perspective. No other permission is needed
- [ ] Show the reports on the page of that race, and on the page of the driver
- [ ] Admins can change, hide and delete reports
- [ ] Admins can restrict a driver: their reports need approval first, or they can't post at all

It could be a kind of article, so keep it in mind when building those.

To decide: whether a driver can only write about races they were in, and what happens to the reports that are already there when a driver is banned from posting.

## Driver of the day
- [ ] **Before building anything: ask Domschka for opinions and ideas**
- [ ] Someone with permission nominates a number of drivers after a race
- [ ] That opens a vote by itself, which closes after a few days (maybe a number of days we can choose)
- [ ] Voting needs signing in, with one vote per person
- [ ] Show the winner on the page of the race, and count the awards on the page of the driver

To decide: who can nominate (editors, stewards or broadcasters), whether the votes so far are visible while the vote is open, and whether drivers can vote for themselves.

## Steward reports and penalties
Stewards add reports to a race, one per incident. They work out the new finishing order themselves, outside the site, and only enter it here.

- [x] A report has:
  - the drivers involved, each with their penalty as text, if any (32 characters at most)
  - for each of them, the number of positions they dropped in this race
  - a video of the incident (YouTube link)
  - a description of the incident
  - a verdict
- [x] A report starts as a draft. As long as it is one, its drivers are shown as "Under investigation" in the results of the race
- [x] A quick way to put an incident under investigation: pick the race and the drivers, and the rest can be filled in later
- [x] The final order of a race, which stewards can arrange however they like:
  - publishing a report shows the order first, with the dropped positions already filled in as a suggestion. The stewards change what they want, and the order counts as soon as the report is published
  - changing, unpublishing or deleting a published report shows the order again, to check whether it is still right
  - a driver who finished can't end up behind one who did not finish
- [x] Show penalties in the results of the race:
  - one penalty: its text, as a link to the report
  - more than one: "2 penalties", which opens a list of them, each with a link to its report
- [x] A part "Steward reports" under each race, with all published reports of that race

How to keep the final order safe:
- There is one final order per race, not one per report. So it doesn't matter in which order penalties count, and changing a report never applies anything twice.
- Store it apart from `results.position`, which stays as it was on track. Saving results and publishing from the broadcasting app both replace all results of a race, and would erase the order of the stewards.
- When the results on track change after that, tell the stewards that the final order has to be checked. Some drivers may be new or gone.
- The standings, records, driver pages, driver cards and link previews should all use the final order. Raise `data_version` when it changes.
- The broadcasting app works out its own standings, so it needs the final order too ("Get data from website"). Otherwise it shows other numbers than the site. Publishing from the app after that may not send the final order back as the result on track.
- Of a draft, the API only gives everyone the race and the drivers. The description, video, penalty and verdict stay with the stewards until it is published.
- A row in the results is already one big link to the driver, so the link to a report needs its own place in it.
- Test at least: two penalties for one driver, a published report that is changed or unpublished, new results after the stewards set an order, and what someone who isn't signed in gets to see of a draft.

To decide:
- The rest of the rule about drivers who did not finish (the answer was "No, but the ...").
- Whether a driver can be disqualified. A result can only be "finished" or "dnf" now.

## Discord bot
- [ ] A bot that can post in a channel and send messages to drivers
- [ ] Drivers choose on the website what they want to hear about, such as race results. Nothing is sent to someone who didn't ask for it

To decide: which other updates there are (a new article, an open vote, a steward report, the next race), and which of them go to a channel.
