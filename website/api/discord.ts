import { channelEvents, type ChannelEvent, type DiscordServer, type DiscordSettings } from '../shared/messages'
import { done, HttpError, json, readBody, type Context, type Env } from './http'

/*
 * Talks to Discord, and remembers in which channels the bot posts. What it posts is in messages.ts.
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

interface Channel {
  id: string
  type: number
  name: string
  position: number
  parent_id: string | null
}

/** With the status that Discord answered, or null when it didn't. */
export class DiscordError extends HttpError {
  constructor(readonly discordStatus: number | null, message: string) {
    super(502, message)
  }
}

export async function ask<T>(env: Env, path: string, body?: object): Promise<T> {
  const isForm = body instanceof FormData
  let response: Response
  try {
    response = await fetch(new URL(`/api/v10${path}`, discordUrl(env)), {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'User-Agent': getUserAgent(env), ...(!isForm && { 'Content-Type': 'application/json' }) },
      body: isForm ? body : body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
  } catch (error) {
    console.error('Discord can not be reached', error)
    throw new DiscordError(null, 'Discord does not answer.')
  }
  if (response.ok) return response.json<T>()

  console.error('Discord refused a request of the bot', path, response.status, await response.text())
  const reasons: Record<number, string> = {
    401: 'Discord does not accept the token of the bot.',
    403: 'The bot is not allowed to use this channel. Give it access in the settings of the channel in Discord.',
    404: 'This channel no longer exists, or the bot is no longer in that server.',
    429: 'Discord is too busy right now.',
  }
  throw new DiscordError(response.status, reasons[response.status] ?? `Something went wrong at Discord (${response.status}).`)
}

/**
 * Never notifies "@everyone" or a person, whatever is in a text.
 * @param picture A JPEG that goes along, with the address "attachment://picture.jpg".
 */
export function send(env: Env, channelId: string, message: object, picture: Uint8Array | null = null) {
  const body = { ...message, allowed_mentions: { parse: [] } }
  const path = `/channels/${channelId}/messages`
  if (!picture) return ask(env, path, body)

  const form = new FormData()
  form.set('payload_json', JSON.stringify(body))
  form.set('files[0]', new Blob([picture], { type: 'image/jpeg' }), 'picture.jpg')
  return ask(env, path, form)
}

/** Null when nothing is posted about this. */
export async function getChannel(env: Env, event: ChannelEvent) {
  if (!env.DISCORD_BOT_TOKEN) return null
  return (await env.DB.prepare('SELECT channel_id AS id FROM discord_channels WHERE event = ?').bind(event).first<{ id: string }>())?.id ?? null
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
  const { results } = await env.DB.prepare('SELECT event, channel_id AS id FROM discord_channels').all<{ event: ChannelEvent; id: string }>()
  const settings: DiscordSettings = {
    hasToken: !!env.DISCORD_BOT_TOKEN,
    inviteUrl: `https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, scope: 'bot', permissions: String(PERMISSIONS) })}`,
    channels: { article: null, results: null, report: null, ...Object.fromEntries(results.map((c) => [c.event, c.id])) },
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

export async function setChannel({ env, request, params }: Context) {
  const event = params[0] as ChannelEvent
  if (!channelEvents.includes(event)) throw new HttpError(404, 'This does not exist.')
  const channelId = (await readBody(request)).matching('channelId', 'The channel', /^\d{1,20}$/)
  if (channelId === null) {
    await env.DB.prepare('DELETE FROM discord_channels WHERE event = ?').bind(event).run()
    return done()
  }

  if (!env.DISCORD_BOT_TOKEN) throw new HttpError(409, 'The bot has no token yet.')
  const { type } = await ask<Channel>(env, `/channels/${channelId}`)
  if (!TEXT_KINDS.includes(type)) throw new HttpError(400, 'The bot can only post in a text channel.')
  await env.DB.prepare('INSERT OR REPLACE INTO discord_channels (event, channel_id) VALUES (?, ?)').bind(event, channelId).run()
  return done()
}
