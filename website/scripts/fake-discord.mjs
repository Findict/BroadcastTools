// Stands in for Discord during development and tests, so nobody needs a real account or secret for that.
import { createServer } from 'node:http'

export const CLIENT_ID = 'fake-client'
export const CLIENT_SECRET = 'fake-secret'
export const BOT_TOKEN = 'fake-bot-token'

/** The first one is admin. */
export const users = [
  { id: '100000000000000001', username: 'boss', global_name: 'Boss (admin)', avatar: null },
  { id: '100000000000000002', username: 'speedy', global_name: 'Speedy', avatar: null },
  { id: '100000000000000003', username: 'rookie', global_name: null, avatar: null },
]

/** Where the bot is. Discord gives the channels in any order, together with categories (4) and voice channels (2). */
export const servers = [
  {
    id: '200000000000000001',
    name: 'Test group',
    channels: [
      { id: '300000000000000003', type: 0, name: 'website-news', position: 1, parent_id: '300000000000000001' },
      { id: '300000000000000002', type: 0, name: 'general', position: 0, parent_id: '300000000000000001' },
      { id: '300000000000000004', type: 2, name: 'Voice', position: 0, parent_id: null },
      { id: '300000000000000001', type: 4, name: 'Text channels', position: 0, parent_id: null },
      { id: '300000000000000005', type: 5, name: 'announcements', position: 3, parent_id: null },
      { id: '300000000000000006', type: 0, name: 'no-access', position: 2, parent_id: '300000000000000001' },
    ],
  },
  { id: '200000000000000002', name: 'Another server', channels: [{ id: '300000000000000007', type: 0, name: 'news', position: 0, parent_id: null }] },
]

/** This one doesn't allow messages of the bot. */
const CLOSED = users[2]

/** Every person has one channel for private messages. */
const privateChannel = (userId) => `5${userId.slice(1)}`

/** With a real bot, which only the test site has, everything that the bot does goes to the real Discord once there is a token. */
export function startFakeDiscord(port = 0, { site, realBot } = {}) {
  /** What the bot sent, the newest last. */
  const messages = []
  /** The pictures that went along, by the number of their message. */
  const pictures = new Map()
  /** The bot can leave them. */
  let joined = servers

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const send = (status, type, body) => response.writeHead(status, { 'Content-Type': type }).end(body)

    const sendJson = (status, value) => send(status, 'application/json', JSON.stringify(value))

    const readBytes = async () => {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      return Buffer.concat(chunks)
    }
    const readText = async () => (await readBytes()).toString()

    /** A message is a form when a picture goes along. */
    const readMessage = async () => {
      const type = request.headers['content-type'] ?? ''
      if (!type.startsWith('multipart/form-data')) return { message: JSON.parse(await readText()), picture: null }
      const form = await new Response(await readBytes(), { headers: { 'Content-Type': type } }).formData()
      return { message: JSON.parse(form.get('payload_json')), picture: form.get('files[0]') }
    }

    if (url.pathname === '/bot' && realBot) {
      // Only for the test site itself, not for any other site that is open in the browser.
      if (request.headers.origin !== site) return sendJson(403, { error: 'Only for the test site.' })
      response.setHeader('Access-Control-Allow-Origin', site)
      response.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE')
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      if (request.method === 'OPTIONS') return response.writeHead(204).end()
      if (request.method === 'DELETE') realBot.disconnect()
      if (request.method === 'PUT') {
        const { token } = JSON.parse(await readText())
        const isRight = await realBot.connect(token).catch(() => null)
        if (!isRight) return sendJson(400, { error: isRight === null ? 'Discord can not be reached with this token.' : 'Discord does not accept this token.' })
      }
      return sendJson(200, { bot: realBot.bot })
    }

    if (url.pathname === '/') {
      const list = messages.map((message, i) => {
        const text = JSON.stringify(message, null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        return `<pre style="white-space: pre-wrap">${text}</pre>${pictures.has(i) ? `<img src="/pictures/${i}" alt="" width="600">` : ''}<hr>`
      })
      return send(200, 'text/html', `<!doctype html><meta charset="utf-8"><title>Fake Discord</title><h1>Messages of the bot</h1>${list.toReversed().join('')}`)
    }

    const picture = pictures.get(Number(/^\/pictures\/(\d+)$/.exec(url.pathname)?.[1]))
    if (picture) return send(200, 'image/jpeg', picture)

    const path = /^\/api\/v10\/(users\/@me\/guilds|users\/@me\/channels|guilds\/(\d+)\/channels|channels\/(\d+)(\/messages)?|users\/@me\/guilds\/(\d+))$/.exec(url.pathname)
    if (path) {
      if (request.headers.authorization !== `Bot ${BOT_TOKEN}`) return sendJson(401, { message: '401: Unauthorized' })
      if (realBot?.bot) {
        try {
          const { message, picture: file } = request.method === 'POST' ? await readMessage() : {}
          const answer = await realBot.forward(path[1], message, file, request.method)
          return answer.status === 204 ? response.writeHead(204).end() : send(answer.status, 'application/json', await answer.text())
        } catch {
          return sendJson(504, { message: 'The real Discord does not answer' })
        }
      }
      const [, , serverId, channelId, isMessage, leftId] = path
      if (leftId) {
        if (request.method !== 'DELETE') return sendJson(405, { message: '405: Method Not Allowed' })
        if (!joined.some((s) => s.id === leftId)) return sendJson(404, { message: 'Unknown Guild', code: 10004 })
        joined = joined.filter((s) => s.id !== leftId)
        return response.writeHead(204).end()
      }
      if (path[1] === 'users/@me/channels') return sendJson(200, { id: privateChannel(JSON.parse(await readText()).recipient_id) })
      if (serverId) return sendJson(200, joined.find((s) => s.id === serverId)?.channels ?? [])
      if (!channelId) return sendJson(200, joined.map(({ id, name }) => ({ id, name })))

      const store = async (to) => {
        const { message, picture: file } = await readMessage()
        if (file) pictures.set(messages.length, Buffer.from(await file.arrayBuffer()))
        messages.push({ ...to, ...message, ...(file && { file: file.name }) })
        return sendJson(200, { id: String(messages.length) })
      }

      const user = users.find((u) => privateChannel(u.id) === channelId)
      if (user === CLOSED) return sendJson(403, { message: 'Cannot send messages to this user', code: 50007 })
      if (user) return store({ to: user.username })

      const channel = joined.flatMap((s) => s.channels.map((c) => ({ ...c, guild_id: s.id }))).find((c) => c.id === channelId)
      if (!channel) return sendJson(404, { message: 'Unknown Channel' })
      if (channel.name === 'no-access') return sendJson(403, { message: 'Missing Access' })
      if (!isMessage) return sendJson(200, channel)
      return store({ channel: channel.name })
    }

    if (url.pathname === '/oauth2/authorize') {
      const back = new URL(url.searchParams.get('redirect_uri'))
      back.searchParams.set('state', url.searchParams.get('state'))
      const link = (key, value, text) => {
        const target = new URL(back)
        target.searchParams.set(key, value)
        return `<p><a href="${target.toString().replaceAll('&', '&amp;')}">${text}</a></p>`
      }
      const links = users.map((u) => link('code', `code-${u.id}`, `Sign in as ${u.global_name ?? u.username}`))
      return send(200, 'text/html', `<!doctype html><meta name="viewport" content="width=device-width"><title>Fake Discord</title><h1>Fake Discord</h1>${links.join('')}${link('error', 'access_denied', 'Cancel')}`)
    }

    if (url.pathname === '/api/v10/oauth2/token' && request.method === 'POST') {
      const form = new URLSearchParams(await readText())
      const isValid = form.get('client_id') === CLIENT_ID && form.get('client_secret') === CLIENT_SECRET && form.get('code')?.startsWith('code-')
      return isValid ? send(200, 'application/json', JSON.stringify({ access_token: form.get('code').slice(5) })) : send(400, 'application/json', '{"error":"invalid_grant"}')
    }

    if (url.pathname === '/api/v10/users/@me') {
      const user = users.find((u) => request.headers.authorization === `Bearer ${u.id}`)
      return user ? send(200, 'application/json', JSON.stringify(user)) : send(401, 'application/json', '{}')
    }

    send(404, 'text/plain', 'Not found')
  })

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, messages, stop: () => server.close() })))
}
