import { isAllowed, type Permission } from '../shared/league'
import { channelEvents, messageKinds, type ChannelEvent, type MessageKind, type Notifications, type PendingMessage } from '../shared/messages'
import { ordinal, seasonName } from '../shared/names'
import { MAX_PICTURE_BYTES } from './articles'
import { ask, DiscordError, getChannel, send } from './discord'
import { done, HttpError, json, now, readBody, type Context, type Env } from './http'
import { getImageType, id } from './league'
import { NAME } from './names'

/*
 * What the bot tells, in channels and to drivers who asked for it.
 *
 * - Something is only news the first time that everyone can see it. See "announced" in the database.
 * - Messages are written down together with the change itself, so none gets lost and none is sent twice.
 * - The browser of whoever made the change sends them right after that, as it can draw the pictures.
 *   When there is no such browser, such as with the broadcasting app, the next one that opens the site does it.
 * - What is still there after a while is sent without a picture of its own, see sendOverdue.
 */

/** Discord shows this as the line next to a message. Green is the one of the site, for everything without a reason for another one. */
const GREEN = 0x4fc3a5
const ORANGE = 0xf28c28
const RED = 0xc9342a
/** Gold, silver and bronze. */
const PODIUM = [0xe0aa35, 0xb4bcc2, 0xc27a44]

/** How long a browser has to send a message, in seconds. After each time that it goes wrong, the next one takes twice as long. */
const PATIENCE = 600
const MAX_TRIES = 8

/** Each message takes two requests to Discord and a few to the database, and the free plan of Cloudflare allows 50 of both. */
const AT_ONCE = 8

/** Someone who fills in old results doesn't have to bother everyone with that. */
const MAX_RACE_AGE = '-14 days'

/** Who can send a message about something: those who can make that happen. */
const senders: Record<MessageKind, Permission> = { article: 'writing', progress: 'writing', results: 'submit', investigation: 'results', report: 'results' }

/** Everything that everyone can see. */
const PUBLIC: Record<ChannelEvent, string> = {
  article: 'SELECT id FROM articles WHERE published_at IS NOT NULL',
  results: 'SELECT id FROM races WHERE id IN (SELECT race_id FROM results)',
  report: 'SELECT id FROM reports WHERE published_at IS NOT NULL',
}

/** The drivers who it is about. Not who wrote an article, as that is no news for them. */
const INVOLVED: Record<ChannelEvent, string> = {
  article: `SELECT s.article_id AS id, s.driver_id FROM article_subjects s JOIN articles a ON a.id = s.article_id
    WHERE s.driver_id IS NOT NULL AND s.driver_id IS NOT (SELECT driver_id FROM claims WHERE user_id = a.author_id AND status = 'confirmed')`,
  results: 'SELECT race_id AS id, driver_id FROM results',
  report: 'SELECT report_id AS id, driver_id FROM report_drivers',
}

const PREVIEWS: Record<ChannelEvent, string> = {
  article: 'SELECT 1 FROM article_previews WHERE article_id =',
  results: 'SELECT 1 FROM race_previews WHERE race_id =',
  report: 'SELECT 1 FROM report_previews WHERE report_id =',
}

const ADD = 'INSERT OR IGNORE INTO messages (kind, subject_id, user_id, server_id, origin, created_at)'

/** Drivers that someone is, as far as they want to hear about this. */
const listeners = (kind: MessageKind) => `(SELECT c.user_id, c.driver_id FROM claims c JOIN notifications n ON n.user_id = c.user_id WHERE c.status = 'confirmed' AND n.${kind} = 1)`

/** Goes after a change that can make something public, to write down the messages about it. Everything that was not news before is now. */
export function announce({ env, url }: Context, kind: ChannelEvent): D1PreparedStatement[] {
  const news = `${PUBLIC[kind]} EXCEPT SELECT subject_id FROM announced WHERE kind = '${kind}'`
  const recent = kind === 'results' ? `SELECT id FROM races WHERE start_time >= datetime('now', '${MAX_RACE_AGE}') AND id IN (${news})` : news
  return [
    ...(env.DISCORD_BOT_TOKEN
      ? [
          env.DB.prepare(
            `${ADD} SELECT '${kind}', x.id, NULL, d.server_id, ?1, ?2 FROM (${recent}) x JOIN discord_channels d ON d.event = '${kind}'
             UNION ALL SELECT '${kind}', x.id, l.user_id, NULL, ?1, ?2 FROM (${recent}) x JOIN (${INVOLVED[kind]}) i ON i.id = x.id JOIN ${listeners(kind)} l ON l.driver_id = i.driver_id`,
          ).bind(url.origin, now()),
        ]
      : []),
    env.DB.prepare(`INSERT INTO announced (kind, subject_id) SELECT '${kind}', id FROM (${news})`),
  ]
}

/**
 * The same for drivers who are under investigation from now on. That is never posted in a channel.
 * @param reportId Without it, this is the report that was just added.
 */
export function announceInvestigation({ env, url }: Context, driverIds: number[], reportId: number | null = null): D1PreparedStatement[] {
  if (!env.DISCORD_BOT_TOKEN || driverIds.length === 0) return []
  return [
    env.DB.prepare(
      `${ADD} SELECT 'investigation', COALESCE(?3, (SELECT MAX(id) FROM reports)), l.user_id, NULL, ?1, ?2 FROM ${listeners('investigation')} l WHERE l.driver_id IN (SELECT value FROM json_each(?4))`,
    ).bind(url.origin, now(), reportId, JSON.stringify(driverIds)),
  ]
}

/** Goes after an editor did something with the article of a driver, for that driver. */
export function announceProgress({ env, url }: Context, articleId: number): D1PreparedStatement[] {
  if (!env.DISCORD_BOT_TOKEN) return []
  return [
    env.DB.prepare(
      `${ADD} SELECT 'progress', (SELECT MAX(id) FROM article_steps WHERE article_id = a.id), a.author_id, NULL, ?1, ?2 FROM articles a JOIN ${listeners('progress')} l ON l.user_id = a.author_id WHERE a.id = ?3`,
    ).bind(url.origin, now(), articleId),
  ]
}

/** Whether publishing an article posts a message. */
export async function willBePosted(env: Env, articleId: number) {
  if (!env.DISCORD_BOT_TOKEN) return false
  return !!(await env.DB.prepare("SELECT 1 FROM discord_channels WHERE event = 'article' AND NOT EXISTS (SELECT 1 FROM announced WHERE kind = 'article' AND subject_id = ?)").bind(articleId).first())
}

// Sending

/** What this user can send right now. */
export async function listPending({ env, user }: Context) {
  const kinds = messageKinds.filter((kind) => isAllowed(user!.roles, senders[kind]))
  if (!env.DISCORD_BOT_TOKEN || kinds.length === 0) return json([])
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.kind, m.subject_id AS subjectId, c.driver_id AS driverId, s.name AS server,
       CASE m.kind ${channelEvents.map((kind) => `WHEN '${kind}' THEN EXISTS (${PREVIEWS[kind]} m.subject_id)`).join(' ')} ELSE 0 END AS hasPreview
     FROM messages m LEFT JOIN claims c ON c.user_id = m.user_id AND c.status = 'confirmed' LEFT JOIN discord_servers s ON s.id = m.server_id
     WHERE m.sent_at IS NULL AND m.failed_at IS NULL AND (m.tries = 0 OR m.created_at + (${PATIENCE} << m.tries) <= ?2) AND (m.user_id IS NULL OR c.driver_id IS NOT NULL) AND m.kind IN (SELECT value FROM json_each(?1))
     ORDER BY m.user_id IS NOT NULL, m.id LIMIT 200`,
  ).bind(JSON.stringify(kinds), now()).all<Omit<PendingMessage, 'hasPreview'> & { hasPreview: number }>()
  return json(results.map((m) => ({ ...m, hasPreview: m.hasPreview === 1 })) satisfies PendingMessage[])
}

/** With the picture of a private message, if it has one of its own. */
export async function sendPending(context: Context) {
  const { env, request, user } = context
  const message = await env.DB.prepare('SELECT kind FROM messages WHERE id = ?').bind(id(context)).first<{ kind: MessageKind }>()
  if (!message) throw new HttpError(404, 'This message does not exist.')
  if (!isAllowed(user!.roles, senders[message.kind])) throw new HttpError(403, 'You are not allowed to do this.')
  return json({ isSent: await deliver(env, id(context), await readPicture(request)) })
}

async function readPicture(request: Request) {
  const picture = new Uint8Array(await request.arrayBuffer())
  if (picture.length === 0) return null
  if (picture.length > MAX_PICTURE_BYTES) throw new HttpError(413, 'This picture is too large.')
  if (getImageType(picture) !== 'image/jpeg') throw new HttpError(400, 'This is not a JPEG image.')
  return picture
}

/** Runs every few minutes, for what no browser sent. */
export async function sendOverdue(env: Env) {
  if (!env.DISCORD_BOT_TOKEN) return
  const { results } = await env.DB.prepare(`SELECT id FROM messages WHERE sent_at IS NULL AND failed_at IS NULL AND created_at + (${PATIENCE} << tries) <= ? ORDER BY created_at LIMIT ${AT_ONCE}`).bind(now()).all<{ id: number }>()
  for (const message of results) {
    try {
      await deliver(env, message.id, null)
    } catch (error) {
      if (!(error instanceof DiscordError)) console.error(error)
      // Then the others have no chance either.
      else if (error.discordStatus === null || [401, 429].includes(error.discordStatus)) return
    }
  }
}

/** Sends the messages about something right away, as far as they fit in one request. The others follow with sendOverdue. */
export async function sendNow(env: Env, kind: MessageKind, subjectId: number) {
  if (!env.DISCORD_BOT_TOKEN) return
  const { results } = await env.DB.prepare('SELECT id FROM messages WHERE kind = ? AND subject_id = ? AND tries = 0 AND sent_at IS NULL AND failed_at IS NULL ORDER BY user_id IS NOT NULL, id LIMIT 5').bind(kind, subjectId).all<{ id: number }>()
  for (const message of results) await deliver(env, message.id, null).catch((error) => console.error(error))
}

/** Sends one message, unless someone else is already doing that. */
async function deliver(env: Env, messageId: number, picture: Uint8Array | null) {
  const message = await env.DB.prepare(
    `UPDATE messages SET claimed_at = ?1, tries = tries + 1 WHERE id = ?2 AND sent_at IS NULL AND failed_at IS NULL AND (claimed_at IS NULL OR claimed_at < ?1 - 60)
     RETURNING kind, subject_id AS subjectId, user_id AS userId, server_id AS serverId, origin, tries`,
  ).bind(now(), messageId).first<{ kind: MessageKind; subjectId: number; userId: number | null; serverId: string | null; origin: string; tries: number }>()
  if (!message) return false

  const { kind, subjectId, userId, serverId, origin, tries } = message
  const finish = (isSent: boolean) => env.DB.prepare(`UPDATE messages SET ${isSent ? 'sent_at' : 'failed_at'} = ? WHERE id = ?`).bind(now(), messageId).run()
  try {
    if (userId === null) {
      const channelId = env.DISCORD_BOT_TOKEN && serverId !== null ? await getChannel(env, serverId, kind as ChannelEvent) : null
      const content = channelId && (await describe(env, origin, kind, subjectId))
      // It was turned off or taken offline in the meantime.
      if (!content) {
        await finish(false)
        return false
      }
      await send(env, channelId, { ...content, ...once(messageId) })
    } else {
      const person = await env.DB.prepare(`SELECT u.discord_id AS discordId, l.driver_id AS driverId FROM ${listeners(kind)} l JOIN users u ON u.id = l.user_id WHERE u.id = ?`).bind(userId).first<{ discordId: string; driverId: number }>()
      const content = person && (await describe(env, origin, kind, subjectId, person.driverId, picture !== null))
      if (!content) {
        await finish(false)
        return false
      }
      await sendPrivately(env, userId, person.discordId, { ...content, ...once(messageId) }, picture)
    }
  } catch (error) {
    // Trying again doesn't help when someone doesn't want messages. A channel can still be repaired by an admin.
    const isFinal = tries >= MAX_TRIES || (userId !== null && error instanceof DiscordError && [400, 403, 404].includes(error.discordStatus ?? 0))
    if (isFinal) await finish(false)
    else await env.DB.prepare('UPDATE messages SET claimed_at = NULL WHERE id = ?').bind(messageId).run()
    throw error
  }
  await finish(true)
  return true
}

/** When Discord did get a message but its answer got lost, trying again doesn't post it twice. */
const once = (messageId: number) => ({ nonce: `message-${messageId}`, enforce_nonce: true })

/** Remembers whether this person can be reached, to tell them on the site. */
export async function sendPrivately(env: Env, userId: number, discordId: string, message: object, picture: Uint8Array | null = null) {
  const setBlocked = (isBlocked: boolean) =>
    env.DB.batch(['notifications', 'reminders'].map((table) => env.DB.prepare(`UPDATE ${table} SET is_blocked = ?1 WHERE user_id = ?2 AND is_blocked <> ?1`).bind(Number(isBlocked), userId)))
  try {
    const { id: channelId } = await ask<{ id: string }>(env, '/users/@me/channels', { recipient_id: discordId })
    await send(env, channelId, message, picture)
  } catch (error) {
    if (error instanceof DiscordError && [400, 403, 404].includes(error.discordStatus ?? 0)) {
      await setBlocked(true)
      throw new DiscordError(error.discordStatus, 'Discord does not let the bot send you messages.')
    }
    throw error
  }
  await setBlocked(false)
}

// What is in a message

/** Shows a text as it was typed, without formatting. */
const escape = (text: string) => text.replace(/[\\*_~`|[\]<>#]/g, '\\$&')

const RACE = `SELECT r.id, r.title, s.title AS season, (SELECT COUNT(*) FROM results WHERE race_id = r.id) AS results, EXISTS (${PREVIEWS.results} r.id) AS hasPreview FROM races r JOIN seasons s ON s.id = r.season_id`

/** With the order of the stewards, if there is one. */
const PLACES = `SELECT d.id AS driverId, d.name, COALESCE(f.place, r.position) AS position, r.status, COALESCE(f.is_disqualified, 0) AS isDisqualified
  FROM results r JOIN drivers d ON d.id = r.driver_id LEFT JOIN final_order f ON f.race_id = r.race_id AND f.driver_id = r.driver_id WHERE r.race_id = ?`

interface Content {
  title: string
  path: string
  text: string
  /** The full address of a picture. */
  picture: string | null
  color?: number
}

/**
 * Everything of the message is made here, so it doesn't depend on what Discord finds behind a link.
 * @param driverId Whom it is for. Without one it is for everyone.
 * @returns Null when it is no longer there for everyone.
 */
async function describe(env: Env, origin: string, kind: MessageKind, subjectId: number, driverId: number | null = null, hasOwnPicture = false) {
  const content = await { article: describeArticle, progress: describeProgress, results: describeResults, investigation: describeInvestigation, report: describeReport }[kind](env, subjectId, driverId, origin)
  if (!content) return null
  const picture = hasOwnPicture ? 'attachment://picture.jpg' : content.picture
  return makeEmbed(env, origin, { ...content, picture })
}

export async function makeEmbed(env: Env, origin: string, { title, path, text, picture, color = GREEN }: Content) {
  const { logo } = (await env.DB.prepare('SELECT l.version AS logo FROM site_settings s LEFT JOIN logos l ON l.id = s.logo_id').first<{ logo: string | null }>())!
  return {
    embeds: [
      {
        color,
        author: { name: 'SSR Grand Prix Classics', url: env.SITE_URL, icon_url: logo ? `${origin}/api/logos/${logo}` : `${env.SITE_URL}/logo.png` },
        title: escape(title),
        url: env.SITE_URL + path,
        description: text,
        ...(picture && { image: { url: picture } }),
      },
    ],
  }
}

/** Discord may still know the address from before, so it is a new one every time. */
const previewUrl = (origin: string, type: string, subjectId: number) => `${origin}/api/previews/${type}/${subjectId}?v=${now()}`

async function describeArticle(env: Env, articleId: number, driverId: number | null, origin: string): Promise<Content | null> {
  const article = await env.DB.prepare('SELECT title, intro FROM articles WHERE id = ? AND published_at IS NOT NULL').bind(articleId).first<{ title: string; intro: string }>()
  if (!article) return null
  const text = escape(article.intro)
  return { title: article.title, path: `/articles/${articleId}`, text: driverId === null ? text : `**There is a new article about you.**\n${text}`, picture: previewUrl(origin, 'articles', articleId) }
}

const progressText = { returned: 'sent your article back to you', rejected: 'did not accept your article', published: 'published your article', reopened: 'took your article offline to review it again' }

/** Nothing when something else happened with it since then. */
async function describeProgress(env: Env, stepId: number, _: number | null, origin: string): Promise<Content | null> {
  const step = await env.DB.prepare(
    `SELECT a.id, a.title, s.action, s.note, ${NAME('u')} AS editor FROM article_steps s JOIN articles a ON a.id = s.article_id LEFT JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.id = (SELECT MAX(id) FROM article_steps WHERE article_id = a.id)`,
  ).bind(stepId).first<{ id: number; title: string; action: keyof typeof progressText; note: string | null; editor: string | null }>()
  if (!step) return null
  const isPublished = step.action === 'published'
  return {
    title: step.title,
    path: `${isPublished ? '' : '/me'}/articles/${step.id}`,
    text: `**${escape(step.editor ?? 'An editor')} ${progressText[step.action]}.**${step.note ? `\n${escape(step.note)}` : ''}`,
    picture: isPublished ? previewUrl(origin, 'articles', step.id) : null,
  }
}

interface RaceRow {
  id: number
  title: string
  season: string
  results: number
  hasPreview: number
}

const raceTitle = (race: RaceRow) => `${race.title}, ${seasonName({ title: race.season })}`

async function describeResults(env: Env, raceId: number, driverId: number | null, origin: string): Promise<Content | null> {
  const [races, places] = await env.DB.batch([
    env.DB.prepare(`${RACE} WHERE r.id = ?`).bind(raceId),
    driverId === null ? env.DB.prepare(`${PLACES} AND COALESCE(f.place, r.position) <= 3 AND COALESCE(f.is_disqualified, 0) = 0 ORDER BY 3`).bind(raceId) : env.DB.prepare(`${PLACES} AND r.driver_id = ?`).bind(raceId, driverId),
  ])
  const race = races.results[0] as RaceRow | undefined
  const rows = places.results as { name: string; position: number; status: string; isDisqualified: number }[]
  if (!race || rows.length === 0) return null

  const content = { title: `Results: ${raceTitle(race)}`, path: `/races/${raceId}`, picture: race.hasPreview ? previewUrl(origin, 'races', raceId) : null }
  if (driverId === null) return { ...content, text: rows.map((r) => `**${r.position}.** ${escape(r.name)}`).join('\n') }
  const [{ position, status, isDisqualified }] = rows
  const place = `**${ordinal(position)}** of ${race.results}`
  const color = isDisqualified || status === 'dnf' ? undefined : PODIUM[position - 1]
  return { ...content, color, text: isDisqualified ? 'You were disqualified.' : status === 'dnf' ? `You did not finish, and are classified ${place}.` : `You finished ${place}.` }
}

async function describeInvestigation(env: Env, reportId: number): Promise<Content | null> {
  const race = await env.DB.prepare(`${RACE} JOIN reports p ON p.race_id = r.id WHERE p.id = ? AND p.published_at IS NULL`).bind(reportId).first<RaceRow>()
  return race && { title: `Under investigation: ${raceTitle(race)}`, path: `/races/${race.id}`, text: 'The stewards are looking at an incident in which you were involved.', picture: null, color: ORANGE }
}

async function describeReport(env: Env, reportId: number, driverId: number | null, origin: string): Promise<Content | null> {
  const [races, drivers] = await env.DB.batch([
    env.DB.prepare(`${RACE} JOIN reports p ON p.race_id = r.id WHERE p.id = ? AND p.published_at IS NOT NULL`).bind(reportId),
    env.DB.prepare(`SELECT d.id, d.name, r.penalty, EXISTS (${PREVIEWS.report} r.report_id) AS hasPreview FROM report_drivers r JOIN drivers d ON d.id = r.driver_id WHERE r.report_id = ? ORDER BY r.penalty IS NULL, d.name`).bind(reportId),
  ])
  const race = races.results[0] as RaceRow | undefined
  const rows = drivers.results as { id: number; name: string; penalty: string | null; hasPreview: number }[]
  if (!race || rows.length === 0) return null

  const own = rows.find((r) => r.id === driverId)
  if (driverId !== null && !own) return null
  const punished = rows.filter((r) => r.penalty !== null)
  const text =
    punished.length === 0
      ? `**No further action**\n${rows.map((r) => escape(r.name)).join(', ')}`
      : !own
        ? `**Penalty**\n${punished.map((r) => `${escape(r.name)}: ${escape(r.penalty!)}`).join('\n')}`
        : own.penalty === null
          ? '**Investigation concluded**'
          : `Your penalty: **${escape(own.penalty)}**`
  // The picture for everyone is about the penalties of others, which is not what a driver gets to hear.
  return { title: `Steward report: ${raceTitle(race)}`, path: `/reports/${reportId}`, text, picture: !own && rows[0].hasPreview ? previewUrl(origin, 'reports', reportId) : null, color: (own ? own.penalty !== null : punished.length > 0) ? RED : GREEN }
}

// Trying it out

/** Shows an admin what a message looks like, with something that is already there. */
export async function sendTest({ env, request, url }: Context) {
  const body = await readBody(request)
  const event = body.oneOf('event', 'The kind of message', channelEvents)
  const subjectId = body.optionalInt('subjectId', 'What it is about')
  const channelId = body.matching('channelId', 'The channel', /^\d{1,20}$/)
  if (channelId === null) throw new HttpError(400, 'Choose a channel first.')
  if (!env.DISCORD_BOT_TOKEN) throw new HttpError(409, 'The bot has no token yet.')
  const message =
    (subjectId !== null && (await describe(env, url.origin, event, subjectId))) || (await makeEmbed(env, url.origin, { title: 'This is a test', path: '', text: 'Messages of the website will be posted here.', picture: null }))
  await send(env, channelId, message)
  return done()
}

// The choices of a driver

/** Null for who can't get any. */
export async function getNotifications(env: Env, userId: number): Promise<Notifications | null> {
  if (!env.DISCORD_BOT_TOKEN) return null
  const row = await env.DB.prepare(`SELECT ${messageKinds.map((kind) => `n.${kind}`).join(', ')}, n.is_blocked AS isBlocked FROM claims c LEFT JOIN notifications n ON n.user_id = c.user_id WHERE c.user_id = ? AND c.status = 'confirmed'`)
    .bind(userId).first<Record<MessageKind | 'isBlocked', number | null>>()
  if (!row) return null
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === 1])) as Notifications
}

async function needDriver({ env, user }: Context) {
  const own = await getNotifications(env, user!.id)
  if (!own) throw new HttpError(409, env.DISCORD_BOT_TOKEN ? 'An admin has to confirm your driver profile first.' : 'There are no messages in Discord yet.')
  return own
}

export async function setNotifications(context: Context) {
  const { env, request, user } = context
  await needDriver(context)
  const body = await readBody(request)
  const values = messageKinds.map((kind) => Number(body.bool(kind)))
  await env.DB.prepare(
    `INSERT INTO notifications (user_id, ${messageKinds.join(', ')}) VALUES (?, ${messageKinds.map(() => '?').join(', ')})
     ON CONFLICT (user_id) DO UPDATE SET ${messageKinds.map((kind) => `${kind} = excluded.${kind}`).join(', ')}`,
  ).bind(user!.id, ...values).run()
  return done()
}

/** So a driver knows right away whether the bot can reach them. */
export async function testNotifications(context: Context) {
  const { env, url, user } = context
  await needDriver(context)
  const { meta } = await env.DB.prepare(
    'INSERT INTO notifications (user_id, tested_at) VALUES (?1, ?2) ON CONFLICT (user_id) DO UPDATE SET tested_at = ?2 WHERE tested_at IS NULL OR tested_at < ?2 - 30',
  ).bind(user!.id, now()).run()
  if (meta.changes === 0) throw new HttpError(429, 'Please wait half a minute before you try that again.')
  const message = await makeEmbed(env, url.origin, { title: 'This works!', path: '/me', text: 'The bot can send you messages. Under **Me** on the website you choose what about.', picture: null })
  await sendPrivately(env, user!.id, user!.discordId, message)
  return done()
}
