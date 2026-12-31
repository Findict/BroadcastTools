import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Draft } from '../shared/articles'
import type { DiscordSettings } from '../shared/league'
import { BOT_TOKEN } from '../scripts/fake-discord.mjs'
import { startApi, type Api } from './api'

const NEWS = '300000000000000003'

let api: Api
let boss: string
let driverId: number

const settings = async (): Promise<DiscordSettings> => (await api.call('GET', '/api/discord', undefined, boss)).body
const choose = (channelId: string | null) => api.call('PUT', '/api/discord/channel', { channelId }, boss)
const add = async () => (await api.call('POST', '/api/articles', { title: 'News' }, boss)).body.id as number
const draft = async (id: number): Promise<Draft> => (await api.call('GET', `/api/drafts/${id}`, undefined, boss)).body
const edit = async (id: number, isPublished: boolean, body = {}) =>
  api.call('PUT', `/api/articles/${id}`, { title: 'News', text: 'Text', about: [], revision: (await draft(id)).revision, isPublished, ...body }, boss)
const post = async (id: number) => api.call('POST', `/api/articles/${id}/post`, undefined, boss)

beforeAll(async () => {
  api = await startApi()
  boss = await api.signIn('100000000000000001')
  driverId = (await api.call('GET', '/api/league')).body.drivers[0].id
  // The API writes down why Discord refused something.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
beforeEach(() => {
  api.env.DISCORD_BOT_TOKEN = BOT_TOKEN
  api.messages.length = 0
})
afterAll(() => api.stop())

describe('the channel of the bot', () => {
  it('can be any text channel of its servers, in the order of Discord', async () => {
    const { servers, channelId, inviteUrl, hasToken, error } = await settings()
    expect([channelId, hasToken, error]).toEqual([null, true, null])
    expect(servers.map((s) => [s.name, s.channels.map((c) => c.name)])).toEqual([
      ['Test group', ['announcements', 'general', 'website-news', 'no-access']],
      ['Another server', ['news']],
    ])
    expect(new URL(inviteUrl).searchParams.get('permissions')).toBe('19456')

    expect((await choose(NEWS)).status).toBe(204)
    expect((await settings()).channelId).toBe(NEWS)
    expect((await api.call('POST', '/api/discord/test', undefined, boss)).status).toBe(204)
    expect(api.messages).toMatchObject([{ channel: 'website-news', allowed_mentions: { parse: [] } }])
  })

  it('has to be one that the bot can use', async () => {
    await choose(NEWS)
    expect((await choose('300000000000000004')).status).toBe(400)
    expect((await choose('../guilds')).status).toBe(400)
    const refused = await choose('300000000000000006')
    expect([refused.status, refused.body.error]).toEqual([502, expect.stringContaining('not allowed')])
    expect((await choose('123')).body.error).toContain('no longer exists')
    expect((await settings()).channelId).toBe(NEWS)
  })

  it('can always be turned off, also when Discord refuses the bot', async () => {
    await choose(NEWS)
    api.env.DISCORD_BOT_TOKEN = 'wrong'
    expect(await settings()).toMatchObject({ channelId: NEWS, servers: [], error: expect.stringContaining('token') })
    expect((await choose(null)).status).toBe(204)
    expect((await settings()).channelId).toBeNull()

    api.env.DISCORD_BOT_TOKEN = undefined
    expect(await settings()).toMatchObject({ hasToken: false, error: null })
    expect((await choose(NEWS)).status).toBe(409)
    expect((await api.call('POST', '/api/discord/test', undefined, boss)).status).toBe(409)
  })

  it('and the token are not in what visitors get', async () => {
    await choose(NEWS)
    const texts = JSON.stringify([(await api.call('GET', '/api/league')).body, await settings()])
    expect(texts).not.toContain(BOT_TOKEN)
    expect(JSON.stringify((await api.call('GET', '/api/league')).body)).not.toContain(NEWS)
  })
})

describe('a new article', () => {
  it('is posted once, whatever happens to it after that', async () => {
    await choose(NEWS)
    const id = await add()
    expect((await post(id)).body).toEqual({ isPosted: false })
    expect((await draft(id)).willBePosted).toBe(true)

    // The site makes the picture first.
    await api.call('PUT', `/api/articles/${id}/preview`, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), boss)
    await edit(id, true, { title: 'A *new* @everyone', text: 'Read [this](https://a.test) first.' })
    const answers = await Promise.all([post(id), post(id)])
    expect(answers.map((a) => a.body.isPosted).sort()).toEqual([false, true])
    expect(api.messages).toHaveLength(1)
    expect(api.messages[0]).toMatchObject({
      channel: 'website-news',
      content: 'New article',
      allowed_mentions: { parse: [] },
      embeds: [
        {
          author: { name: 'SSR Grand Prix Classics', icon_url: 'https://site.test/league/logo.png' },
          title: 'A \\*new\\* @everyone',
          description: 'Read this first.',
          url: `https://site.test/league/articles/${id}`,
          image: { url: expect.stringContaining(`https://api.test/api/previews/articles/${id}?v=`) },
        },
      ],
      components: [{ components: [{ label: 'Read the article', url: `https://site.test/league/articles/${id}` }] }],
    })

    await edit(id, true, { text: 'Corrected' })
    expect((await post(id)).body.isPosted).toBe(false)
    await edit(id, false)
    expect((await draft(id)).willBePosted).toBe(false)
    await edit(id, true)
    expect((await post(id)).body.isPosted).toBe(false)
    expect(api.messages).toHaveLength(1)
  })

  it('names a confirmed author', async () => {
    await choose(NEWS)
    await api.env.DB.prepare("INSERT INTO claims (user_id, driver_id, status, created_at) SELECT id, ?, 'confirmed', 0 FROM users WHERE discord_id = '100000000000000001'").bind(driverId).run()
    await api.env.DB.prepare("UPDATE drivers SET name = 'Under_score' WHERE id = ?").bind(driverId).run()
    const id = await add()
    await edit(id, true)
    await post(id)
    expect(api.messages[0].content).toBe('New article by Under\\_score')
  })

  it('has the logo of the site next to its name', async () => {
    await choose(NEWS)
    await api.env.DB.prepare('UPDATE site_settings SET logo_id = (SELECT MIN(id) FROM logos)').run()
    const { version } = (await api.env.DB.prepare('SELECT version FROM logos ORDER BY id LIMIT 1').first<{ version: string }>())!
    await api.call('POST', '/api/discord/test', undefined, boss)
    expect(api.messages[0].embeds[0].author.icon_url).toBe(`https://api.test/api/logos/${version}`)
  })

  it('can be tried again when Discord refused it', async () => {
    await choose(NEWS)
    const id = await add()
    await edit(id, true)
    api.env.DISCORD_BOT_TOKEN = 'wrong'
    expect((await post(id)).status).toBe(502)
    api.env.DISCORD_BOT_TOKEN = BOT_TOKEN
    expect((await post(id)).body.isPosted).toBe(true)
    expect(api.messages).toHaveLength(1)
  })

  it('can be shown as a test, without counting as posted', async () => {
    await choose(NEWS)
    const id = await add()
    await edit(id, true, { title: 'Newest' })
    await api.env.DB.prepare('UPDATE articles SET published_at = 9999999999 WHERE id = ?').bind(id).run()
    expect((await api.call('POST', '/api/discord/test', undefined, boss)).status).toBe(204)
    expect(api.messages[0].content).toMatch(/^Test: New article/)
    expect(api.messages[0]).toMatchObject({ embeds: [{ title: 'Newest' }], components: [{}] })
    expect((await post(id)).body.isPosted).toBe(true)
  })

  it('is not new any more when there was no channel at the time', async () => {
    await choose(null)
    const id = await add()
    await edit(id, true)
    expect((await post(id)).body.isPosted).toBe(false)
    await choose(NEWS)
    expect((await post(id)).body.isPosted).toBe(false)
    expect(api.messages).toEqual([])
  })
})
