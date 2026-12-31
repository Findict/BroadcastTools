import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BOT_TOKEN, startFakeDiscord } from '../scripts/fake-discord.mjs'
import { createRealBot } from '../scripts/real-bot.mjs'

const SITE = 'http://localhost:5173'
const TOKEN = 'the-real-token'

/** Stands in for the real Discord. */
let discord: Server
let relay: { url: string; stop: () => void }
let received: { path: string; authorization?: string; form?: FormData }[] = []
let refusesFiles = false

const bot = (method: string, body?: object, origin = SITE) =>
  fetch(`${relay.url}/bot`, { method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
const post = (embed: object, rest = {}) =>
  fetch(`${relay.url}/api/v10/channels/12/messages`, { method: 'POST', headers: { Authorization: `Bot ${BOT_TOKEN}` }, body: JSON.stringify({ content: 'New article', embeds: [embed], ...rest }) })
const payload = () => JSON.parse(received.at(-1)!.form!.get('payload_json') as string)

beforeAll(async () => {
  discord = createServer(async (request, response) => {
    if (request.url === '/picture.jpg') return response.writeHead(200, { 'Content-Type': 'image/jpeg' }).end('picture')
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk)
    const { authorization } = request.headers
    const form = request.method === 'POST' ? await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': request.headers['content-type']! } }).formData() : undefined
    received.push({ path: request.url!, authorization, form })
    const status = authorization !== `Bot ${TOKEN}` ? 401 : refusesFiles && form?.has('files[0]') ? 403 : 200
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(request.url!.endsWith('@me') ? { id: '77', username: 'SSR' } : []))
  })
  await new Promise<void>((resolve) => discord.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${(discord.address() as AddressInfo).port}`
  relay = await startFakeDiscord(0, { site: SITE, realBot: createRealBot(SITE, url) } as never)
  pictureUrl = `${url}/picture.jpg`
})
let pictureUrl: string
afterAll(() => {
  relay.stop()
  discord.close()
})

describe('a real bot on the test site', () => {
  it('is only used with a token that Discord accepts, and never tells it', async () => {
    expect((await bot('PUT', { token: TOKEN }, 'https://evil.test')).status).toBe(403)
    expect((await bot('PUT', { token: 'wrong' })).status).toBe(400)
    expect(await (await bot('GET')).json()).toEqual({ bot: null })
    const answer = await (await bot('PUT', { token: TOKEN })).text()
    expect(JSON.parse(answer)).toEqual({ bot: { id: '77', name: 'SSR' } })
    expect(answer).not.toContain(TOKEN)
  })

  it('sends the pictures along, and links to the real site', async () => {
    const embed = { title: 'News', url: `${SITE}/articles/6`, author: { name: 'SSR', url: SITE, icon_url: pictureUrl }, image: { url: pictureUrl } }
    expect((await post(embed, { components: [{ url: `${SITE}/articles/6` }] })).status).toBe(200)
    expect(received.at(-1)).toMatchObject({ path: '/api/v10/channels/12/messages', authorization: `Bot ${TOKEN}` })
    const { embeds, components } = payload()
    const names = ['files[0]', 'files[1]'].map((key) => `attachment://${(received.at(-1)!.form!.get(key) as File).name}`)
    expect(embeds[0]).toMatchObject({ url: 'https://ssr.findict.net/articles/6', author: { name: 'SSR', url: 'https://ssr.findict.net' } })
    expect([embeds[0].image.url, embeds[0].author.icon_url].sort()).toEqual(names.sort())
    expect(new Set(names).size).toBe(2)
    expect(components).toEqual([{ url: 'https://ssr.findict.net/articles/6' }])
    expect(await (received.at(-1)!.form!.get('files[0]') as File).text()).toBe('picture')
  })

  it('leaves the picture out when it is not there, or not allowed', async () => {
    await post({ title: 'News', image: { url: `${pictureUrl}x` } })
    expect(payload().embeds).toEqual([{ title: 'News' }])
    refusesFiles = true
    expect((await post({ title: 'News', image: { url: pictureUrl } })).status).toBe(200)
    expect(payload().embeds).toEqual([{ title: 'News' }])
  })

  it('stops when it is disconnected', async () => {
    received = []
    expect(await (await bot('DELETE')).json()).toEqual({ bot: null })
    expect((await post({ title: 'News' })).status).toBe(404)
    expect(received).toEqual([])
  })
})
