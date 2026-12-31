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

export function startFakeDiscord(port = 0) {
  /** What the bot sent, the newest last. */
  const messages = []

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const send = (status, type, body) => response.writeHead(status, { 'Content-Type': type }).end(body)

    const sendJson = (status, value) => send(status, 'application/json', JSON.stringify(value))

    if (url.pathname === '/') {
      const text = JSON.stringify(messages.toReversed(), null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      return send(200, 'text/html', `<!doctype html><meta charset="utf-8"><title>Fake Discord</title><h1>Messages of the bot</h1><pre style="white-space: pre-wrap">${text}</pre>`)
    }

    const path = /^\/api\/v10\/(users\/@me\/guilds|guilds\/(\d+)\/channels|channels\/(\d+)(\/messages)?)$/.exec(url.pathname)
    if (path) {
      if (request.headers.authorization !== `Bot ${BOT_TOKEN}`) return sendJson(401, { message: '401: Unauthorized' })
      const [, , serverId, channelId, isMessage] = path
      if (serverId) return sendJson(200, servers.find((s) => s.id === serverId)?.channels ?? [])
      if (!channelId) return sendJson(200, servers.map(({ id, name }) => ({ id, name })))

      const channel = servers.flatMap((s) => s.channels).find((c) => c.id === channelId)
      if (!channel) return sendJson(404, { message: 'Unknown Channel' })
      if (channel.name === 'no-access') return sendJson(403, { message: 'Missing Access' })
      if (!isMessage) return sendJson(200, channel)
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      messages.push({ channel: channel.name, ...JSON.parse(Buffer.concat(chunks).toString()) })
      return sendJson(200, { id: String(messages.length) })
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
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const form = new URLSearchParams(Buffer.concat(chunks).toString())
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
