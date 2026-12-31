# Analysis of the website ideas

Belongs to [TODO.md](TODO.md), which has the full description of each idea. This file sorts them, and says how complex and how feasible each one is. Checked against the code and the live site on 31 December 2026.

**In short:** everything on the list is possible with what the site runs on now (GitHub Pages and the free plan of Cloudflare). Nothing needs a paid service. The hardest part is the final order of the stewards, because it changes the points everywhere, also in the broadcasting app. The Discord bot depends most on others.

**Ideas 1 to 6 are built.** What is written about them below is from before that.

## Overview, in the suggested order

| # | Idea | Complexity | Feasibility | Needs first |
| --- | --- | --- | --- | --- |
| 1 | Drivers change their nationality | Small | High | – |
| 2 | Separate permissions | Medium | High | – |
| 3 | Steward reports, investigations and penalties | Medium | High | 2 |
| 4 | Final order by the stewards, on the site and in the app | Large | High, with the most risk | 3 |
| 5 | Articles | Medium | High | 2 |
| 6 | Race reports by drivers | Medium | High | Easier after 5 |
| 7 | Discord messages in a channel | Small | High | Someone who manages the Discord server |
| 8 | Driver of the day | Medium | High | Domschka's ideas, 2 |
| 9 | Discord messages to drivers | Large | Medium | 7, a bot in the server |

What the words mean:
- **Small:** a few files, no difficult choices. **Medium:** new tables, API and pages, but separate from what is there. **Large:** changes how existing parts work, or needs parts that the site doesn't have yet.
- **High:** we can build it with what we have. **Medium:** possible, but it partly depends on something we don't control.

Why this order:
- Nationality is small and stands alone, so it can go first or in between.
- Permissions decide who can do what in almost everything after it.
- Steward reports are most useful while a season is running, and the first race of Season 9 is on 31 January 2027. If that matters less than news on the site, 5 and 6 can go before 3 and 4: they don't depend on each other.
- The Discord bot was one idea. Messages in a channel are much simpler than messages to drivers, so they are split here.

## 1. Drivers change their nationality
**Complexity: small. Feasibility: high.**

- The **Me** page, the list of countries and the check for a confirmed profile are all there already. It needs one new address in the API and one small form.
- Publishing from the app replaces the flag by the one in the app. That needs a mark on the driver, as names have now. The app gets the new flag with "Get data from website".
- An editor can still change the flag, as now.

## 2. Separate permissions
**Complexity: medium. Feasibility: high.**

- A lot of small changes, none of them hard. 24 addresses in the API ask for an editor and 6 for an admin, and the two that the app uses check for an editor too. The menu, the pages under **Manage** and the badge on the **Me** page follow the same roles.
- The danger is forgetting one. A test that goes through all addresses with every permission covers that.
- **Don't rebuild the `users` table.** I tried it on a test database: it silently deletes every driver claim, and sign-ins and connection codes hang on that table in the same way. A new table for permissions next to it is safe.
- Remove the old `role` column in a later update, not in the same one. The database is updated just before the API, so the old API would fail for a moment.

Points in the list that need a closer look:
- "None includes another" and "Admin: all of the above" contradict each other. Suggestion: admin includes everything, the other three stand apart.
- "Post updates" is a strong permission. Publishing from the app changes a whole season: teams, drivers and scoring tables too, not just results.

## 3. Steward reports, investigations and penalties
**Complexity: medium. Feasibility: high.**

- Mostly new tables and pages next to what is there. Checking a YouTube link and showing the video already exist.
- What the public may see of a draft (only the race and the drivers) has to be decided in the API, not on the page. Otherwise anyone can read the rest.
- A row in the results is one big link to the driver. A link inside a link isn't allowed, so the row has to be rebuilt a bit. That row is used on many pages, so check them all, also on a phone.
- This can go online without the final order. Penalties are then only shown, and don't change any points yet.

## 4. Final order by the stewards
**Complexity: large. Feasibility: high, but this is where mistakes hurt most.**

On the site this is easier than it looks: standings, records, driver pages and link previews all get their results from one place (`shared/standings.ts`). Using the final order there changes them all at once.

What makes it large:
- **It has to be stored apart from the results**, and linked to the race and not to a result. Saving results first deletes them all. In my test, an order linked to the results was gone after that, and one linked to the race was still there.
- **The app calculates its own points** and has one position per result. It needs a second one, in its database, its standings and its graphics. The original position must stay, as that is the one to publish.
- **Everyone needs the new version of the app.** v1.1 doesn't know about a final order, so it would show other points than the site during a broadcast. Put the site and the app out together.
- Dropped positions are only a suggestion: with two penalties in one race, the result depends on which one you apply first. So it is right that the stewards have the last word.

Suggestion for disqualification: store it with the final order, not as a new kind of result. Then publishing from the app can't undo it.

## 5. Articles
**Complexity: medium. Feasibility: high.**

- **Text:** simple formatting (bold, links, lists) is enough. The site must never show raw HTML that someone typed, as that could take over the account of a reader.
- **Loading:** every visitor downloads all league data at once (158 KB, 17 KB compressed). Articles need an address of their own, or every visit gets slower with each article.
- **Link previews:** these are made when the site is built, which is with every change and once a night. The link to a new article works at once, but Discord shows the general preview until the next build. Idea 7 partly solves this, as such a message can have its own title and text.
- **Pictures:** possible in the database, as with logos now, if they are made smaller first (2 MB each at most, 500 MB in total). Cloudflare also has separate storage with 10 GB free. Suggestion: start with text and one picture at the top.

## 6. Race reports by drivers
**Complexity: medium, or small to medium when articles are there. Feasibility: high.**

- Writing and showing text can be shared with articles. New are the rights: only your own report, and only with a confirmed profile.
- Admins need tools from the first day: change, hide, delete, and approval first for some drivers. This is the first text by drivers that goes online without anyone looking at it.
- Suggestion: only about races they were in, one report per race, and reports stay when someone may no longer post. An admin can still hide them.

## 7. Discord messages in a channel
**Complexity: small. Feasibility: high.**

- This doesn't need a bot. Discord can give a channel its own address to send messages to (a webhook). Someone who manages the server has to make it.
- That address is a secret, so it goes into the settings of GitHub, never into the code. The script that puts the site online has to pass it on, as it only knows one secret now.
- If Discord doesn't answer, saving on the site must still work.
- Good first messages: a new article, a published steward report, and results. Suggestion: a button to send it, so correcting a typo doesn't send a second message.

## 8. Driver of the day
**Complexity: medium. Feasibility: high.** Waiting for Domschka's ideas, so nothing is fixed yet.

- Closing by itself is simple: save the end time, and don't accept votes after it. Nothing has to run at that moment.
- One vote per account is easy, one per person is not: someone can have several Discord accounts. If that matters, only let confirmed drivers vote, but then viewers can't.
- Decide what happens when two drivers have the same number of votes.
- Suggestion: stewards nominate, the votes stay hidden until the end, and drivers can't vote for themselves.

## 9. Discord messages to drivers
**Complexity: large. Feasibility: medium.**

- The site already knows the Discord account of everyone who signed in, so nobody has to sign in again.
- **It depends on others.** A server admin has to add the bot, and a driver only gets messages if they are in that server and allow them. So some messages will never arrive.
- **Discord is strict about this.** Its rules say that messages should start with something the user did, and that a bot that starts too many conversations too fast can be blocked. Choosing for it on the site, as in the list, is needed.
- **Sending has to be spread out.** The free plan allows 50 requests to other services at a time, and a first message takes two. So this needs a waiting list in the database, and a task that sends a few every minute.
- The **Me** page now promises "No messages, no servers, no email address". That text has to change.
- Suggestion: do 7 first, and see whether drivers still miss something.

## Decisions to make

| Question | For | Suggestion |
| --- | --- | --- |
| Is "Post updates" about publishing from the app? | 2 | Yes, and call it "Publish from the app", which is clearer |
| Can a steward publish from the app without it? | 2 | No, keep them apart. Give both to those who need both |
| The rest of the rule about drivers who did not finish | 4 | Only you can answer this. The rule so far: someone who finished never ends up behind someone who didn't |
| Can a driver be disqualified? | 4 | Yes, without points, and at the bottom |
| Can an article belong to a race, season or driver? | 5 | Yes, optional, and only one at first |
| Can an article have pictures? | 5 | One at the top to start with |
| Can a driver write about races they weren't in? | 6 | No |
| What happens to old reports after a ban? | 6 | They stay, an admin can hide them |
| Who nominates, are votes visible, can you vote for yourself? | 8 | Ask Domschka first |
| Which updates go to a channel? | 7 | Articles, steward reports and results |

## Limits of the free plans

| What | Limit |
| --- | --- |
| Requests to the API | 100,000 per day |
| Database | 500 MB, 5 million rows read and 100,000 rows written per day |
| Going back to an older database | 7 days |
| Tasks that run at set times | 5 |
| Requests to other services, such as Discord | 50 per request or task |

Sources: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Discord: Create DM](https://discord.com/developers/docs/resources/user). One page of Cloudflare names a higher number of rows read, so this uses the lower one.
