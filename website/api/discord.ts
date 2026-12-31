import type { DiscordServer, DiscordSettings } from '../shared/league'
import { done, HttpError, json, now, readBody, type Context, type Env } from './http'
import { id } from './league'

/*
 * The bot only sends messages, so it doesn't have to be online: a request to Discord is enough.
 * It belongs to the same application as signing in.
 */

export const discordUrl = (env: Env) => env.DISCORD_URL || 'https://discord.com'

export const getUserAgent = (env: Env) => `DiscordBot (${env.SITE_URL}, 1.0)`

/** See channels, send messages and show embeds. */
const PERMISSIONS = 1024 + 2048 + 16384

/** Kinds of channels: text and announcements. Others can't be posted in, or only in threads. */
const [CATEGORY, TEXT_KINDS] = [4, [0, 5]]

/** Each server takes a request, and Cloudflare allows 50 of those at a time. */
const MAX_SERVERS = 20

/** Like the border of the pictures. */
const GOLD = 0xe0aa35

interface Channel {
  id: string
  type: number
  name: string
  position: number
  parent_id: string | null
}

async function ask<T>(env: Env, path: string, body?: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(new URL(`/api/v10${path}`, discordUrl(env)), {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'User-Agent': getUserAgent(env), 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
  } catch (error) {
    console.error('Discord can not be reached', error)
    throw new HttpError(502, 'Discord does not answer.')
  }
  if (response.ok) return response.json<T>()

  console.error('Discord refused a request of the bot', path, response.status, await response.text())
  const reasons: Record<number, string> = {
    401: 'Discord does not accept the token of the bot.',
    403: 'The bot is not allowed to use this channel. Give it access in the settings of the channel in Discord.',
    404: 'This channel no longer exists, or the bot is no longer in that server.',
    429: 'Discord is too busy right now.',
  }
  throw new HttpError(502, reasons[response.status] ?? `Something went wrong at Discord (${response.status}).`)
}

/** Null when the bot has nowhere to post. */
export async function getChannel(env: Env) {
  if (!env.DISCORD_BOT_TOKEN) return null
  return (await env.DB.prepare('SELECT discord_channel_id AS id FROM site_settings').first<{ id: string | null }>())!.id
}

async function findServers(env: Env): Promise<DiscordServer[]> {
  const servers = await ask<{ id: string; name: string }[]>(env, '/users/@me/guilds')
  return Promise.all(
    servers.slice(0, MAX_SERVERS).map(async ({ id, name }) => {
      const channels = await ask<Channel[]>(env, `/guilds/${id}/channels`)
      // In the same order as in Discord, where those without a category come first.
      const categories = new Map(channels.filter((c) => c.type === CATEGORY).map((c) => [c.id, c.position]))
      const place = (c: Channel) => (c.parent_id === null ? -1 : (categories.get(c.parent_id) ?? -1))
      const sorted = channels.filter((c) => TEXT_KINDS.includes(c.type)).sort((a, b) => place(a) - place(b) || a.position - b.position)
      return { name, channels: sorted.map((c) => ({ id: c.id, name: c.name })) }
    }),
  )
}

export async function getSettings({ env }: Context) {
  const { id: channelId } = (await env.DB.prepare('SELECT discord_channel_id AS id FROM site_settings').first<{ id: string | null }>())!
  const settings: DiscordSettings = {
    hasToken: !!env.DISCORD_BOT_TOKEN,
    inviteUrl: `https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, scope: 'bot', permissions: String(PERMISSIONS) })}`,
    channelId,
    servers: [],
    error: null,
  }
  try {
    if (settings.hasToken) settings.servers = await findServers(env)
  } catch (error) {
    // The messages can still be turned off.
    if (!(error instanceof HttpError)) throw error
    settings.error = error.message
  }
  return json(settings)
}

export async function setChannel({ env, request }: Context) {
  const channelId = (await readBody(request)).matching('channelId', 'The channel', /^\d{1,20}$/)
  if (channelId !== null) {
    if (!env.DISCORD_BOT_TOKEN) throw new HttpError(409, 'The bot has no token yet.')
    const { type } = await ask<Channel>(env, `/channels/${channelId}`)
    if (!TEXT_KINDS.includes(type)) throw new HttpError(400, 'The bot can only post in a text channel.')
  }
  await env.DB.prepare('UPDATE site_settings SET discord_channel_id = ?').bind(channelId).run()
  return done()
}

/** Shows what the message of a new article looks like, with the newest one. */
export async function sendTest(context: Context) {
  const { env } = context
  const channelId = await getChannel(env)
  if (channelId === null) throw new HttpError(409, 'Choose a channel first.')
  const newest = await env.DB.prepare('SELECT id FROM articles WHERE published_at IS NOT NULL ORDER BY published_at DESC, id DESC LIMIT 1').first<{ id: number }>()
  if (newest) {
    const message = await describeArticle(context, newest.id)
    await send(env, channelId, { ...message, content: `Test: ${message.content}` })
  } else {
    await send(env, channelId, { embeds: [{ color: GOLD, title: 'This is a test', url: env.SITE_URL, description: 'New articles on the website will be posted here.' }] })
  }
  return done()
}

/** Never notifies "@everyone" or a person, whatever is in a text. */
const send = (env: Env, channelId: string, message: object) => ask(env, `/channels/${channelId}/messages`, { ...message, allowed_mentions: { parse: [] } })

/** Shows a text as it was typed, without formatting. */
const escape = (text: string) => text.replace(/[\\*_~`|[\]<>#]/g, '\\$&')

/** Everything of the message is made here, so it doesn't depend on what Discord finds behind a link. */
async function describeArticle({ env, url }: Context, articleId: number) {
  const { title, intro, author, logo } = (await env.DB.prepare(
    `SELECT a.title, a.intro, d.name AS author, (SELECT l.version FROM site_settings s JOIN logos l ON l.id = s.logo_id) AS logo FROM articles a
     LEFT JOIN claims c ON c.user_id = a.author_id AND c.status = 'confirmed' LEFT JOIN drivers d ON d.id = c.driver_id WHERE a.id = ?`,
  ).bind(articleId).first<{ title: string; intro: string; author: string | null; logo: string | null }>())!
  const page = `${env.SITE_URL}/articles/${articleId}`
  return {
    content: author ? `New article by ${escape(author)}` : 'New article',
    embeds: [
      {
        color: GOLD,
        author: { name: 'SSR Grand Prix Classics', url: env.SITE_URL, icon_url: logo ? `${url.origin}/api/logos/${logo}` : `${env.SITE_URL}/logo.png` },
        title: escape(title),
        url: page,
        description: escape(intro),
        // Discord may still know this address from before.
        image: { url: `${url.origin}/api/previews/articles/${articleId}?v=${now()}` },
      },
    ],
    // A row with one button, of the kind that opens a page.
    components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Read the article', url: page }] }],
  }
}

/**
 * Posts an article that was just published for the first time. For any other article this does nothing.
 * The site asks for this after it made the picture, so the message has that too.
 */
export async function postArticle(context: Context) {
  const { env } = context
  const articleId = id(context)
  // Before sending, so two requests at the same time can't both do it. Without a channel, it doesn't count as new any more later on.
  const { meta } = await env.DB.prepare('UPDATE articles SET posted_at = ? WHERE id = ? AND published_at IS NOT NULL AND posted_at IS NULL').bind(now(), articleId).run()
  const channelId = await getChannel(env)
  if (meta.changes === 0 || channelId === null) return json({ isPosted: false })

  try {
    await send(env, channelId, {
      ...(await describeArticle(context, articleId)),
      // When Discord did get the message but its answer got lost, trying again doesn't post it twice.
      nonce: `article-${articleId}`,
      enforce_nonce: true,
    })
  } catch (error) {
    await env.DB.prepare('UPDATE articles SET posted_at = NULL WHERE id = ?').bind(articleId).run()
    throw error
  }
  return json({ isPosted: true })
}
