// Stands in for Discord during development and tests, so nobody needs a real account or secret for that.
import { createServer } from 'node:http'

export const CLIENT_ID = 'fake-client'
export const CLIENT_SECRET = 'fake-secret'

/** The first one is admin. */
export const users = [
  { id: '100000000000000001', username: 'boss', global_name: 'Boss (admin)', avatar: null },
  { id: '100000000000000002', username: 'speedy', global_name: 'Speedy', avatar: null },
  { id: '100000000000000003', username: 'rookie', global_name: null, avatar: null },
]

export function startFakeDiscord(port = 0) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const send = (status, type, body) => response.writeHead(status, { 'Content-Type': type }).end(body)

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

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() })))
}
