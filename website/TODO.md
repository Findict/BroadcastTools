# Website feature ideas

A temporary list: remove this file when everything on it is done or has moved somewhere else.

## Roles
- [x] Replace the one role per member by separate roles, in the database, the API and **Manage → Members**
- [x] Everyone who is an editor now becomes a steward, so nobody loses anything

| Role | What it allows |
| --- | --- |
| Steward | Race results, seasons, teams and drivers, steward reports, and publishing from the broadcasting app |
| Broadcaster | Only publishing from the broadcasting app |
| Editor | Articles, reviewing those of drivers, and approving or flagging the race reports of drivers |
| Driver | Comes by itself with a confirmed profile: their own names, nationality and race reports |
| Admin | Everything, also members and this site |

## Nationality of drivers
- [x] A driver with a confirmed profile can change their own nationality (the flag) on their **Me** page. No approval needed

Mind this: publishing from the broadcasting app sends the flag of every driver along, so it would undo the change. Names that an admin approved are already protected against that (`has_approved_names`), and this needs the same.

## New drivers
- [x] Someone who isn't a driver on the site yet can ask to become one, with a display name and a nationality. Once an admin approves it, the driver appears and is theirs

## Articles
- [x] Editors can write, change and publish articles
- [x] Show the newest ones on the home page
- [x] Drivers can write articles too. An editor claims, changes, publishes or rejects them, and they go back and forth until both agree on a version
- [x] Whoever gets such an article sees what the other one changed

An article can be about any number of races, drivers, seasons and steward reports, and is then shown on those pages too. The text is Markdown. It can have one picture, at the top.

## Race reports by drivers
- [x] Everyone with a confirmed driver profile can write a report of a race from their own perspective. No other permission is needed
- [x] Show the reports on the page of that race, and on the page of the driver
- [x] Admins can change, hide and delete reports
- [x] Editors can approve reports, and flag one that is wrong. Then the driver needs approval, and the admins get to see it
- [x] Admins can restrict a driver: their reports need approval first, or they can't post at all

Drivers can only write about races they were in, one report for each race. When someone can't post any more, their old reports stay until they or an admin delete them.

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
  - stewards can disqualify a driver, who then ends up behind everyone else and gets no points
  - race control in the app always shows the result on track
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

## Discord bot
- [x] A bot that posts new articles in a channel, which an admin chooses under **Manage → This site**
- [x] Race results and steward reports in a channel, each in its own or not at all
- [x] More than one server, each with its own channels, and a way to leave one
- [x] Private messages to drivers about articles, the review of their own articles, results and investigations. They choose those under **Me**, and nothing is sent to someone who didn't ask for it
- [x] A reminder for editors and admins of what is waiting for them, on the days and at the time that they choose

To decide: which other updates there are, such as an open vote or the next race.
