# SSR Grand Prix Classics website

The website with all seasons, race results and drivers. It stands apart from the broadcasting app: it has its own code, its own database and its own deployment.

| Part | Where it lives | Folder |
| --- | --- | --- |
| The site (Vue) | GitHub Pages | `src` |
| The API, which signs people in and saves changes | Cloudflare Workers | `api` |
| The database (SQLite) | Cloudflare D1 | `migrations` |

Both have a free plan that is more than enough for this.

Every push to `main` puts the site online, through `.github/workflows/website.yml`. That file is the only thing outside this folder, because GitHub only looks there.

It also runs every night. That is for the previews of links in Discord and other apps: each race, season, driver, article and steward report gets a small page with its own title, description and picture, made from the data at that moment (see `src/linkPictures.ts`). New articles and steward reports are often shared right away, so each build also prepares a page for the next 16 of both. Those have a general text and a picture from the API, which the browser of the editor or steward draws when publishing. GitHub stops this after 60 days without any change in the repository and sends an email about it. One click on **Actions → Website → Enable workflow** starts it again.

## Setting it up (once)

### 1. GitHub Pages

In the repository: **Settings → Pages → Build and deployment → Source**: choose **GitHub Actions**.

The site uses its own address, `ssr.findict.net`, which is filled in on that same page. Turn on **Enforce HTTPS** there. That is only possible once GitHub has made the certificate, which can take up to a day after the address was added.

### 2. Cloudflare

1. Make a free account on [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). You don't need a domain or a credit card.
2. Open **Workers & Pages** once. Cloudflare then gives you an address that ends in `workers.dev`. You can change the first part of it there.
3. Copy the **Account ID**, which is on that same page.
4. Go to [Account API tokens](https://dash.cloudflare.com/?to=/:account/api-tokens), choose **Create Token** and start from scratch. Under **Permission policies**:
   - Leave the scope at **Entire Account**.
   - Search for `Workers` and choose **Admin** in the row that is just called **Workers** (not "Workers Scripts", which is the old version). The first deployment has to create the API, and Editor isn't allowed to.
   - Search for `D1` and choose **Edit** (or **Write**).
   - Leave everything else empty.
5. Choose **Review token** and then **Create token**. Copy it right away: it is only shown once.

### 3. Discord

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and choose **New Application**. Its name and picture are what people see when they sign in.
2. Under **OAuth2**, copy the **Client ID**. Choose **Reset Secret** and copy the **Client Secret**.
3. Your own Discord user ID: in Discord, turn on **Settings → Advanced → Developer Mode**, then right-click your own name and choose **Copy User ID**.

### 4. Fill it in on GitHub

In the repository: **Settings → Secrets and variables → Actions**.

On the tab **Secrets**, which nobody can read afterwards:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | The token of step 2 |
| `DISCORD_CLIENT_SECRET` | The client secret of step 3 |

On the tab **Variables**:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | The account ID of step 2 |
| `ADMIN_DISCORD_IDS` | Your Discord user ID. More than one is possible, with commas in between |
| `DISCORD_CLIENT_ID` | The client ID of step 3. Fill this one in last: from then on the site goes online |

### 5. The first deployment

1. Push to `main`, or go to **Actions → Website → Run workflow**.
2. When it is done, open that run. Its summary shows a **redirect address** that ends in `/api/auth/callback`.
3. In the Discord Developer Portal, under **OAuth2 → Redirects**, add exactly that address and save.

Now you can sign in on the site, and you are admin right away.

### 6. The Discord bot (optional)

The bot posts new articles, race results and steward reports in channels, and sends private messages to drivers who asked for that. It is part of the application of step 3, and only sends messages, so Discord shows it as offline.

1. In the Discord Developer Portal, open that application and go to **Bot**. Turn **Public Bot** off, so only you can add it to a server. If that is refused, first set **Installation → Install Link** to **None**. The **Privileged Gateway Intents** can stay off.
2. Choose **Reset Token** and copy the token. Whoever has it can post as the bot, so only put it in one place: on GitHub, as a secret with the name `DISCORD_BOT_TOKEN` (see step 4).
3. Go to **Actions → Website → Run workflow**.
4. On the site, go to **Manage → This site** and choose **Add the bot to a server**. You need the permission **Manage Server** there.
5. On that same page, choose **Edit** next to the server. Choose a channel for each kind of message, or leave it off, and send a test message. A private channel first has to give the bot access.

The bot can be in more than one server, each with its own channels. It posts nothing in a server until you choose a channel there. With **Leave** it goes away again. Drivers can only get private messages when they are in a server with the bot, and allow direct messages from its members.

## Who can do what

- **Everyone** can see everything, without signing in.
- **Signed in with Discord**: can claim one driver profile, and sees their own results on the home page. Whoever isn't in the list yet can ask for a new driver under **Me**, with a display name and a nationality. An admin approves it under **Manage → Members**, which adds the driver and links them right away. Once an admin confirmed that profile, they can change their nationality, choose what the Discord bot tells them, write reports about their races, and ask for another display name and nickname, which an admin has to approve under **Manage → Members**. This is the role **Driver**, which nobody has to give.

The other roles come from an admin, under **Manage → Members**. Someone can have more than one:

- **Steward**: can change seasons, races, results, teams, drivers, logos and scoring tables, and write steward reports. Can also publish from the broadcasting app.
- **Broadcaster**: can only publish from the broadcasting app. That includes changes to the season, its teams and its drivers.
- **Editor**: can write articles, review those of drivers, and approve or flag the race reports that drivers write.
- **Admin**: can do all of the above, confirm and change who belongs to which driver, give roles, and restrict or ban drivers who write race reports. Who is banned can't write articles either. Under **Manage → This site** they can replace the logo next to the title and the Discord link, and choose where the Discord bot posts.

In the code, a role is a set of permissions. Which ones is in one place: `shared/league.ts`.

Whoever is in `ADMIN_DISCORD_IDS` is always admin.

## Results from the broadcasting app

Nobody has to enter results twice: the broadcasting app has a **Publish to website** button in race control and at every series and race. It first shows what will change, and only saves after another click.

To connect the app, which is needed once on each computer:

1. Sign in on the site as a steward or broadcaster and go to **Manage → Broadcasting app**.
2. Choose **Make a connection code** and copy it.
3. In the app, choose **Publish to website** and paste the code.

Good to know:

- The site checks with every use whether the person who made the code still has the right role. Someone who lost it can't publish any more. Removing the code on that same page works right away too.
- Publishing never deletes anything. What is only on the site stays there, and the app shows that as well.
- What is empty in the app doesn't erase what is on the site. A logo that is already on the site keeps its picture.
- Names of drivers that an admin approved on the site are not changed by the app, and neither is a nationality that a driver chose.
- The other way around: **Get data from website**, on the page with all series in the app, replaces everything in the app by what is on the site. It makes a backup first. This works without a connection code.

## Steward reports

Stewards can put drivers under investigation, on the page of a race or under **Manage**. That starts a report as a draft. Until it is published, visitors only see that those drivers are under investigation: the API sends nothing else of a draft to them. After that, the report is on the page of the race, and the penalties are in the results with a link to it. Every published report also has a page of its own, with a **Copy link** button to share it.

When a report is published, the steward also sees the order of the race, with the penalties of that report already in it, and can change it. Stewards can also change the order without a report, to correct a mistake. First come the drivers who finished, then those who did not, and then those who are disqualified, who get no points. That **final order** counts for the points and all standings. The result on track is kept next to it, which is the one that you see when you edit the results. When the result on track changes later on, by hand or from the broadcasting app, the final order stays and the site asks the stewards to check it. The broadcasting app gets the final order with **Get data from website**. Its standings use it, but race control always shows the result on track.

## Articles

Editors write articles under **Manage → Articles**. A new one is a draft that only editors can see, until it is published. The newest three are on the home page and all of them under **Articles** in the menu. An article can have one picture at the top (the site makes it smaller by itself). It can be about any number of races, drivers, seasons and published steward reports: it links to those, and their pages show the article. The author is only named when they have a confirmed driver profile.

### Articles by drivers

Everyone with a confirmed driver profile can write articles as well, under **Me** or **Articles**. Editors are trusted writers, so what they write there needs no review. Those of other drivers only go online once the driver and an editor agree on a version:

1. The driver writes a draft that nobody else can see, and sends it to the editors.
2. An editor claims it under **Manage → Articles**, and publishes it as it is, sends it back with changes, or doesn't accept it. Then it is a draft of the driver again.
3. The driver accepts the version of the editor, which publishes it, or changes it and sends it to the editors again. They can also cancel, which makes it a draft again.

Whoever gets it sees what the other one changed (see `shared/diff.ts`), a message if there is one, and everyone who worked on it before. An editor can ask to be named with the article, which the driver can undo like any other change. That needs a confirmed driver profile too. In a review, nobody can publish their own changes (see `api/reviews.ts`). To correct something later, an editor takes the article offline and reviews it again. Someone who becomes an editor can continue with their own articles without a review.

### The text

The text is [Markdown](https://commonmark.org/help/), also with tables and ~~struck~~ words (see `shared/text.ts`). Buttons above the text put in the most common things. Race reports by drivers have the same, only without pictures from other websites: those become a link. A text is never shown as HTML, so nothing that someone types can do anything on the page of a reader. A link to a new article works right away, with its own picture in Discord. The title and the author next to that picture follow after the next deployment, which is every night.

## Messages in Discord

Under **Manage → This site**, admins see the servers of the bot. In each server they choose a channel for each of these, or turn it off:

- **New article**: when an article is published.
- **Race results**: when the results of a race go online, from the site or from the broadcasting app. Not for races of more than two weeks ago.
- **Steward report**: when a report is published. An open investigation is never posted in a channel.

Drivers with a confirmed profile choose under **Me → Notifications** what they get a private message about. Everything is off until they turn it on:

- an article about them
- an article that they wrote, each time that an editor sends it back, doesn't accept it, publishes it or takes it offline
- the results of a race that they were in, with a picture of their own result and the new standings
- an investigation that involves them, when it starts
- the report of that investigation, with only their own penalty

Editors and admins also have **Me → Reminder**: one private message with how much is waiting for them, such as articles to review and driver profiles to confirm. They choose the days, the time on their own clock and what it is about. Nothing is sent when nothing is waiting (see `api/reminders.ts`).

News is only sent the first time. Changing it or publishing it again sends nothing, and unpublishing it doesn't remove a message.

How it works: the API writes down what has to be sent, together with the change itself (see `api/messages.ts`). The browser of whoever made the change then draws the pictures and has the messages sent. After publishing from the broadcasting app there is no such browser, so that happens as soon as an admin, steward, broadcaster or editor opens the site. What is still waiting after 10 minutes is sent without the personal picture. When Discord refuses a message in a channel, the site tries again for about a day.

## Race reports by drivers

Whoever has a confirmed driver profile can write one report about each race that they were in, on the page of that race or under **Me**. It is on the page of the race and of the driver right away. Under **Manage → Members**, admins choose for each person whether their reports go online right away, only after approval (restricted), or whether they can't post at all (banned). What is already online stays there when that choice changes.

Under **Manage → Race reports by drivers**, editors approve the reports of restricted drivers, but not their own. When something is wrong with a report, they can flag it. It leaves the site right away, the driver becomes restricted, and admins see it under **Manage**, with a number in the menu. Only an admin can put a flagged report back. Admins can also change, hide and delete all reports.

In the code these are called "stories", because "reports" are those of the stewards.

## Videos and the calendar

- Every race can have a link to its video on YouTube, under **Manage → Seasons → the race**. It is shown at the top of the page of the race.
- The video of a steward report plays on the site itself. YouTube is only contacted for the picture until a visitor presses play.
- `/api/calendar.ics` on the API has all races for calendar apps, and `/api/seasons/9/calendar.ics` only those of one season. Such apps look there for changes by themselves. For Google Calendar, visitors download a file instead, which they import there.

## The database

The files in `migrations` run once each, in order. The first ones made the database and filled it with all results up to season 8, and with the videos of the races. After that, all changes come from the site and the broadcasting app, and a deployment leaves them alone.

To change the structure, add a new file such as `0020_something.sql`. If it changes data, let it raise the number in `data_version` as well, as `0008_race_videos.sql` does. Never change a file that has been online.

Something went wrong? Cloudflare can take the database back to any minute of the last 7 days (free plan):

```
npx wrangler login
npx wrangler d1 time-travel restore ssr-league --timestamp 2027-02-01T18:00:00Z
```

And this saves a copy of everything on your own computer:

```
npx wrangler d1 export ssr-league --remote --output backup.sql
```

## Working on it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173. This uses a database on your own computer and a fake Discord, where you choose who you are. The first one is admin. What the bot sends is on http://127.0.0.1:8799. To see it in a real channel, fill in the token of the bot under **Manage → This site**. That field is only on the test site, and the token is forgotten when it stops.

- `npm run check` looks for mistakes in the code.
- `npm test` runs the tests. One of them checks that all standings are the same as in the broadcasting app (`test/broadcasting-app.json` has the numbers of that app).
