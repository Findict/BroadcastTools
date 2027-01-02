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
  guild_id: string
}

/** Discord calls a server a guild. */
interface Guild {
  id: string
  name: string
}

/** With the status that Discord answered, or null when it didn't. */
export class DiscordError extends HttpError {
  constructor(readonly discordStatus: number | null, message: string) {
    super(502, message)
  }
}

export async function ask<T>(env: Env, path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
  const isForm = body instanceof FormData
  let response: Response
  try {
    response = await fetch(new URL(`/api/v10${path}`, discordUrl(env)), {
      method,
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'User-Agent': getUserAgent(env), ...(!isForm && { 'Content-Type': 'application/json' }) },
      body: isForm ? body : body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
  } catch (error) {
    console.error('Discord can not be reached', error)
    throw new DiscordError(null, 'Discord does not answer.')
  }
  if (response.status === 204) return undefined as T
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

/** Null when nothing is posted about this in that server. */
export const getChannel = async (env: Env, serverId: string, event: ChannelEvent) =>
  (await env.DB.prepare('SELECT channel_id AS id FROM discord_channels WHERE server_id = ? AND event = ?').bind(serverId, event).first<{ id: string }>())?.id ?? null

const getGuilds = (env: Env) => ask<Guild[]>(env, '/users/@me/guilds')

/** In the same order as in Discord, where those without a category come first. */
async function getChannels(env: Env, guildId: string) {
  const channels = await ask<Channel[]>(env, `/guilds/${guildId}/channels`)
  const categories = new Map(channels.filter((c) => c.type === CATEGORY).map((c) => [c.id, c.position]))
  const place = (c: Channel) => (c.parent_id === null ? -1 : (categories.get(c.parent_id) ?? -1))
  const sorted = channels.filter((c) => TEXT_KINDS.includes(c.type)).sort((a, b) => place(a) - place(b) || a.position - b.position)
  return sorted.map((c) => ({ id: c.id, name: c.name }))
}

/** Those with a chosen channel. */
async function getSavedServers(env: Env) {
  const { results } = await env.DB.prepare('SELECT s.id, s.name, c.event, c.channel_id AS channelId FROM discord_servers s JOIN discord_channels c ON c.server_id = s.id ORDER BY s.name').all<Guild & { event: ChannelEvent; channelId: string }>()
  const servers = new Map<string, DiscordServer>()
  for (const { id, name, event, channelId } of results) {
    if (!servers.has(id)) servers.set(id, { id, name, isHere: true, channels: [], chosen: { ...NOTHING } })
    servers.get(id)!.chosen[event] = channelId
  }
  return servers
}

const NOTHING: DiscordServer['chosen'] = { article: null, results: null, report: null }

async function findServers(env: Env, saved: Map<string, DiscordServer>): Promise<DiscordServer[]> {
  const guilds = await getGuilds(env)
  const shown = guilds.sort((a, b) => Number(saved.has(b.id)) - Number(saved.has(a.id)) || a.name.localeCompare(b.name)).slice(0, MAX_SERVERS)
  const here = await Promise.all(shown.map(async ({ id, name }) => ({ id, name, isHere: true, channels: await getChannels(env, id), chosen: saved.get(id)?.chosen ?? { ...NOTHING } })))
  const gone = [...saved.values()].filter((s) => !guilds.some((g) => g.id === s.id))
  return [...here, ...gone.map((s) => ({ ...s, isHere: false }))]
}

export async function getSettings({ env }: Context) {
  const saved = await getSavedServers(env)
  const settings: DiscordSettings = {
    hasToken: !!env.DISCORD_BOT_TOKEN,
    inviteUrl: `https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, scope: 'bot', permissions: String(PERMISSIONS) })}`,
    servers: [...saved.values()],
    error: null,
  }
  try {
    if (settings.hasToken) settings.servers = await findServers(env, saved)
  } catch (error) {
    // The messages can still be turned off.
    if (!(error instanceof HttpError)) throw error
    settings.error = error.message
  }
  return json(settings)
}

/** The server in the address. Discord's own numbers are too long for the other kind of number in there. */
function getServerId({ params }: Context) {
  if (!/^\d{1,20}$/.test(params[0])) throw new HttpError(404, 'This server does not exist.')
  return params[0]
}

const needToken = (env: Env) => {
  if (!env.DISCORD_BOT_TOKEN) throw new HttpError(409, 'The bot has no token yet.')
}

/** Sets all channels of one server. Kinds that are left out are off. */
export async function setChannels(context: Context) {
  const { env, request } = context
  const serverId = getServerId(context)
  const body = (await readBody(request)).object('channels', 'The channels')
  const chosen = channelEvents.flatMap((event) => {
    const id = body.matching(event, 'The channel', /^\d{1,20}$/)
    return id === null ? [] : [{ event, id }]
  })
  if (chosen.length === 0) {
    await forget(env, serverId).run()
    return done()
  }

  // Only asks Discord about what is new, so one kind can be turned off when another channel has a problem.
  const { results } = await env.DB.prepare('SELECT channel_id AS id FROM discord_channels WHERE server_id = ?').bind(serverId).all<{ id: string }>()
  const added = new Set(chosen.map((c) => c.id).filter((id) => !results.some((r) => r.id === id)))
  const changes: D1PreparedStatement[] = []
  if (added.size > 0) {
    needToken(env)
    const guild = (await getGuilds(env)).find((g) => g.id === serverId)
    if (!guild) throw new HttpError(409, 'The bot is not in this server.')
    for (const channel of await Promise.all([...added].map((id) => ask<Channel>(env, `/channels/${id}`)))) {
      if (channel.guild_id !== serverId) throw new HttpError(400, 'This channel is in another server.')
      if (!TEXT_KINDS.includes(channel.type)) throw new HttpError(400, 'The bot can only post in a text channel.')
    }
    changes.push(env.DB.prepare('INSERT INTO discord_servers (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name').bind(serverId, guild.name))
  }
  await env.DB.batch([
    ...changes,
    env.DB.prepare('DELETE FROM discord_channels WHERE server_id = ?').bind(serverId),
    ...chosen.map(({ event, id }) => env.DB.prepare('INSERT INTO discord_channels (server_id, event, channel_id) VALUES (?, ?, ?)').bind(serverId, event, id)),
  ])
  return done()
}

/** Also the messages that were still waiting for it. */
const forget = (env: Env, serverId: string) => env.DB.prepare('DELETE FROM discord_servers WHERE id = ?').bind(serverId)

/** Also works when someone already removed the bot there. */
export async function leaveServer(context: Context) {
  const { env } = context
  const serverId = getServerId(context)
  needToken(env)
  try {
    await ask(env, `/users/@me/guilds/${serverId}`, undefined, 'DELETE')
  } catch (error) {
    if (!(error instanceof DiscordError) || error.discordStatus !== 404) throw error
  }
  await forget(env, serverId).run()
  return done()
}
