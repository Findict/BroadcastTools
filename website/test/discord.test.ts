import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Draft } from '../shared/articles'
import type { LeagueData } from '../shared/league'
import type { ChannelEvent, DiscordSettings, MessageKind, PendingMessage } from '../shared/messages'
import { BOT_TOKEN } from '../scripts/fake-discord.mjs'
import { startApi, type Api } from './api'

const NEWS = '300000000000000003'
const [GROUP, OTHER] = ['200000000000000001', '200000000000000002']
/** The channel of the other server. */
const OTHER_NEWS = '300000000000000007'
const SPEEDY = '100000000000000002'
/** Discord refuses private messages for this one. */
const ROOKIE = '100000000000000003'

let api: Api
let boss: string

const settings = async (): Promise<DiscordSettings> => (await api.call('GET', '/api/discord', undefined, boss)).body
const chosen = async (serverId = GROUP) => (await settings()).servers.find((s) => s.id === serverId)?.chosen
const save = (serverId: string, channels: object) => api.call('PUT', `/api/discord/servers/${serverId}`, { channels }, boss)
/** Changes one channel, and keeps the others. */
const choose = async (channelId: string | null, event: ChannelEvent = 'article', serverId = GROUP) => save(serverId, { ...(await chosen(serverId)), [event]: channelId })
const leave = (serverId: string) => api.call('DELETE', `/api/discord/servers/${serverId}`, undefined, boss)
const test = (event: ChannelEvent = 'article', subjectId: number | null = null, channelId: string | null = NEWS) => api.call('POST', '/api/discord/test', { event, subjectId, channelId }, boss)
const add = async () => (await api.call('POST', '/api/articles', { title: 'News' }, boss)).body.id as number
const draft = async (id: number): Promise<Draft> => (await api.call('GET', `/api/drafts/${id}`, undefined, boss)).body
const edit = async (id: number, isPublished: boolean, body = {}) =>
  api.call('PUT', `/api/articles/${id}`, { title: 'News', text: 'Text', about: [], revision: (await draft(id)).revision, isPublished, ...body }, boss)
const pending = async (token = boss): Promise<PendingMessage[]> => (await api.call('GET', '/api/messages', undefined, token)).body
/** What the site does after every change. */
async function deliver(picture?: Uint8Array) {
  for (const { id } of await pending()) await api.call('POST', `/api/messages/${id}/send`, picture, boss)
}
const league = async (): Promise<LeagueData> => (await api.call('GET', '/api/league')).body
const [GREEN, ORANGE, RED] = [0x4fc3a5, 0xf28c28, 0xc9342a]
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])

beforeAll(async () => {
  api = await startApi()
  boss = await api.signIn('100000000000000001')
  // The API writes down why Discord refused something.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
beforeEach(() => {
  api.env.DISCORD_BOT_TOKEN = BOT_TOKEN
  api.messages.length = 0
})
afterAll(() => api.stop())

describe('the channels of the bot', () => {
  it('can be any text channel of its servers, in the order of Discord', async () => {
    const { servers, inviteUrl, hasToken, error } = await settings()
    expect([hasToken, error]).toEqual([true, null])
    const nothing = { article: null, results: null, report: null }
    expect(servers.map((s) => [s.id, s.name, s.isHere, s.channels.map((c) => c.name), s.chosen])).toEqual([
      [OTHER, 'Another server', true, ['news'], nothing],
      [GROUP, 'Test group', true, ['announcements', 'general', 'website-news', 'no-access'], nothing],
    ])
    expect(new URL(inviteUrl).searchParams.get('permissions')).toBe('19456')

    expect((await choose(NEWS)).status).toBe(204)
    expect(await chosen()).toEqual({ ...nothing, article: NEWS })
    expect(await chosen(OTHER)).toEqual(nothing)
  })

  it('can be tried before they are saved', async () => {
    expect((await test('results', null, OTHER_NEWS)).status).toBe(204)
    expect(api.messages).toMatchObject([{ channel: 'news', allowed_mentions: { parse: [] } }])
    expect((await test('results', null, null)).status).toBe(400)
    expect((await test('results', null, '../guilds')).status).toBe(400)
    expect((await test('results', null, '300000000000000006')).body.error).toContain('not allowed')
  })

  it('have to be ones that the bot can use, in that server', async () => {
    await choose(NEWS)
    expect((await choose('300000000000000004')).status).toBe(400)
    expect((await choose('../guilds')).status).toBe(400)
    expect((await choose(OTHER_NEWS)).body.error).toContain('another server')
    const refused = await choose('300000000000000006')
    expect([refused.status, refused.body.error]).toEqual([502, expect.stringContaining('not allowed')])
    expect((await choose('123')).body.error).toContain('no longer exists')
    expect((await save('999', { article: NEWS })).status).toBe(409)
    expect((await save('x', { article: NEWS })).status).toBe(404)
    expect((await api.call('PUT', `/api/discord/servers/${GROUP}`, {}, boss)).status).toBe(400)
    expect(await chosen()).toMatchObject({ article: NEWS })
  })

  it('are only for admins', async () => {
    const speedy = await api.signIn(SPEEDY)
    expect((await api.call('GET', '/api/discord', undefined, speedy)).status).toBe(403)
    expect((await api.call('PUT', `/api/discord/servers/${GROUP}`, { channels: {} }, speedy)).status).toBe(403)
    expect((await api.call('DELETE', `/api/discord/servers/${GROUP}`, undefined, speedy)).status).toBe(403)
    expect(await chosen()).toMatchObject({ article: NEWS })
  })

  it('can always be turned off, also when Discord refuses the bot', async () => {
    await save(GROUP, { article: NEWS, report: NEWS })
    api.env.DISCORD_BOT_TOKEN = 'wrong'
    expect(await settings()).toMatchObject({ servers: [{ id: GROUP, name: 'Test group', channels: [], chosen: { article: NEWS, results: null, report: NEWS } }], error: expect.stringContaining('token') })
    expect((await choose(null)).status).toBe(204)
    expect(await chosen()).toEqual({ article: null, results: null, report: NEWS })
    expect((await choose(null, 'report')).status).toBe(204)
    expect((await settings()).servers).toEqual([])
    expect((await leave(GROUP)).status).toBe(502)

    api.env.DISCORD_BOT_TOKEN = undefined
    expect(await settings()).toMatchObject({ hasToken: false, error: null })
    expect((await choose(NEWS)).status).toBe(409)
    expect((await test()).status).toBe(409)
    expect((await leave(GROUP)).status).toBe(409)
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
    expect(await pending()).toEqual([])
    expect((await draft(id)).willBePosted).toBe(true)

    await edit(id, true, { title: 'A *new* @everyone', text: 'Read [this](https://a.test) first.' })
    const [message, ...others] = await pending()
    expect([message, others]).toEqual([{ id: expect.any(Number), kind: 'article', subjectId: id, driverId: null, server: 'Test group', hasPreview: false }, []])
    await api.call('PUT', `/api/articles/${id}/preview`, JPEG, boss)
    expect(await pending()).toEqual([{ ...message, hasPreview: true }])

    const answers = await Promise.all([1, 2].map(() => api.call('POST', `/api/messages/${message.id}/send`, undefined, boss)))
    expect(answers.map((a) => a.body.isSent).sort()).toEqual([false, true])
    expect(api.messages).toHaveLength(1)
    expect(api.messages[0]).toMatchObject({
      channel: 'website-news',
      allowed_mentions: { parse: [] },
      embeds: [
        {
          author: { name: 'SSR Grand Prix Classics', icon_url: 'https://site.test/league/logo.png' },
          title: 'A \\*new\\* @everyone',
          description: 'Read this first.',
          color: GREEN,
          url: `https://site.test/league/articles/${id}`,
          image: { url: expect.stringContaining(`https://api.test/api/previews/articles/${id}?v=`) },
        },
      ],
    })

    // Nothing but the embed.
    expect(Object.keys(api.messages[0]).sort()).toEqual(['allowed_mentions', 'channel', 'embeds', 'enforce_nonce', 'nonce'])

    await edit(id, true, { text: 'Corrected' })
    await edit(id, false)
    expect((await draft(id)).willBePosted).toBe(false)
    await edit(id, true)
    expect(await pending()).toEqual([])
    expect(api.messages).toHaveLength(1)
  })

  it('has the logo of the site next to its name', async () => {
    await choose(NEWS)
    await api.env.DB.prepare('UPDATE site_settings SET logo_id = (SELECT MIN(id) FROM logos)').run()
    const { version } = (await api.env.DB.prepare('SELECT version FROM logos ORDER BY id LIMIT 1').first<{ version: string }>())!
    await test()
    expect(api.messages[0].embeds[0].author.icon_url).toBe(`https://api.test/api/logos/${version}`)
  })

  it('can be shown as a test, without counting as posted', async () => {
    await choose(NEWS)
    const id = await add()
    await edit(id, true, { title: 'Newest' })
    expect((await test('article', id)).status).toBe(204)
    expect(api.messages[0]).toMatchObject({ embeds: [{ title: 'Newest' }] })
    await deliver()
    expect(api.messages).toHaveLength(2)
  })

  it('is not new any more when there was no channel at the time', async () => {
    await choose(null)
    const id = await add()
    await edit(id, true)
    await choose(NEWS)
    await edit(id, false)
    await edit(id, true)
    expect(await pending()).toEqual([])
  })

  it('is not posted when it is offline again, or the channel is turned off', async () => {
    await choose(NEWS)
    const [first, second] = [await add(), await add()]
    await edit(first, true)
    await edit(first, false)
    await deliver()
    await edit(second, true)
    await choose(null)
    await deliver()
    expect([api.messages, await pending()]).toEqual([[], []])
  })

  it('is tried again later when Discord refused it, without any browser', async () => {
    await choose(NEWS)
    await edit(await add(), true, { title: 'Later' })
    const [{ id }] = await pending()
    const age = (minutes: number) => api.env.DB.prepare('UPDATE messages SET created_at = unixepoch() - ? WHERE id = ?').bind(minutes * 60, id).run()

    api.env.DISCORD_BOT_TOKEN = 'wrong'
    expect((await api.call('POST', `/api/messages/${id}/send`, undefined, boss)).status).toBe(502)
    api.env.DISCORD_BOT_TOKEN = BOT_TOKEN
    // Not at every visit.
    expect(await pending()).toEqual([])
    await age(15)
    await api.runSchedule()
    expect(api.messages).toEqual([])
    await age(25)
    await api.runSchedule()
    await api.runSchedule()
    expect(api.messages).toMatchObject([{ embeds: [{ title: 'Later' }] }])
  })

  it('can only be sent by who may publish it', async () => {
    await choose(NEWS)
    await edit(await add(), true)
    const [{ id }] = await pending()
    const speedy = await api.signIn(SPEEDY)
    expect(await pending(speedy)).toEqual([])
    expect((await api.call('POST', `/api/messages/${id}/send`, undefined, speedy)).status).toBe(403)
    expect((await api.call('GET', '/api/messages')).status).toBe(401)
    expect((await api.call('POST', `/api/messages/${id}/send`, new Uint8Array([1, 2, 3]), boss)).status).toBe(400)
    await deliver()
    expect(api.messages).toHaveLength(1)
  })
})

/** A race that is over, with the drivers of its season, and no results yet. */
async function addRace(daysAgo = 1) {
  const data = await league()
  const seasonId = data.races.find((r) => data.results.some((x) => x.raceId === r.id))!.seasonId
  const startTime = new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')
  const { body } = await api.call('POST', '/api/races', { seasonId, title: 'Test Grand Prix', roundNumber: 90 + daysAgo, flagCode: 'nl', laps: 10, startTime, scoringTableId: data.scoringTables[0].id, video: '' }, boss)
  return { id: body.id as number, driverIds: data.entries.filter((e) => e.seasonId === seasonId).map((e) => e.driverId) }
}

const setResults = (raceId: number, driverIds: number[], last: 'finished' | 'dnf' = 'finished') =>
  api.call('PUT', `/api/races/${raceId}/results`, { results: driverIds.map((driverId, i) => ({ driverId, teamId: null, position: i + 1, status: i === driverIds.length - 1 ? last : 'finished', fastestLap: false })) }, boss)

/** Makes someone this driver, who wants to hear about these things. */
async function listen(discordId: string, driverId: number, kinds: MessageKind[]) {
  const token = await api.signIn(discordId)
  await api.env.DB.prepare("DELETE FROM claims WHERE driver_id = ?1 OR user_id = (SELECT id FROM users WHERE discord_id = ?2)").bind(driverId, discordId).run()
  await api.env.DB.prepare("INSERT INTO claims (user_id, driver_id, status, created_at) SELECT id, ?, 'confirmed', 0 FROM users WHERE discord_id = ?").bind(driverId, discordId).run()
  const answer = await api.call('PUT', '/api/me/notifications', { article: false, results: false, investigation: false, report: false, ...Object.fromEntries(kinds.map((k) => [k, true])) }, token)
  expect(answer.status).toBe(204)
  return token
}

describe('results', () => {
  it('are posted once, with who was on the podium', async () => {
    await choose(NEWS, 'results')
    const { id, driverIds } = await addRace()
    expect(await pending()).toEqual([])
    await setResults(id, driverIds.slice(0, 5))
    await api.call('PUT', `/api/races/${id}/preview`, JPEG, boss)
    await deliver()
    const { drivers } = await league()
    const names = driverIds.slice(0, 3).map((d) => drivers.find((x) => x.id === d)!.name.replace(/[\\*_~`|[\]<>#]/g, '\\$&'))
    expect(api.messages).toMatchObject([
      {
        channel: 'website-news',
        embeds: [
          {
            title: expect.stringMatching(/^Results: Test Grand Prix, /),
            color: GREEN,
            url: `https://site.test/league/races/${id}`,
            description: names.map((n, i) => `**${i + 1}.** ${n}`).join('\n'),
            image: { url: expect.stringContaining(`https://api.test/api/previews/races/${id}?v=`) },
          },
        ],
      },
    ])
    expect((await api.send(`/api/previews/races/${id}`)).headers.get('Content-Type')).toBe('image/jpeg')

    await setResults(id, driverIds.slice(0, 6))
    await setResults(id, [])
    await setResults(id, driverIds.slice(0, 6))
    expect(await pending()).toEqual([])
  })

  it('of long ago are not news', async () => {
    await choose(NEWS, 'results')
    const { id, driverIds } = await addRace(20)
    await setResults(id, driverIds.slice(0, 5))
    expect(await pending()).toEqual([])
  })

  it('go to the drivers who want that, with their own picture', async () => {
    await choose(null, 'results')
    const { id, driverIds } = await addRace()
    const speedy = await listen(SPEEDY, driverIds[3], ['results'])
    await listen('100000000000000001', driverIds[1], ['article', 'investigation', 'report'])
    await setResults(id, driverIds.slice(0, 5))
    expect(await pending()).toMatchObject([{ kind: 'results', subjectId: id, driverId: driverIds[3] }])
    expect(await pending(speedy)).toEqual([])
    await deliver(JPEG)
    expect(api.messages).toMatchObject([{ to: 'speedy', file: 'picture.jpg', embeds: [{ description: 'You finished **4th** of 5.', color: GREEN, image: { url: 'attachment://picture.jpg' } }] }])

    const next = await addRace(2)
    await setResults(next.id, driverIds.slice(0, 4), 'dnf')
    await deliver()
    expect(api.messages[1]).toMatchObject({ to: 'speedy', embeds: [{ description: 'You did not finish, and are classified **4th** of 4.' }] })
    expect(api.messages[1].embeds[0].image).toBeUndefined()

    // Gold, silver and bronze, but not for who didn't finish.
    api.messages.length = 0
    for (const [place, last] of [[1], [2], [3], [3, 'dnf']] as [number, 'dnf'?][]) {
      const podium = await addRace(3)
      const others = driverIds.filter((d) => d !== driverIds[3])
      await setResults(podium.id, [...others.slice(0, place - 1), driverIds[3]], last)
      await deliver()
    }
    expect(api.messages.map((m) => m.embeds[0].color)).toEqual([0xe0aa35, 0xb4bcc2, 0xc27a44, GREEN])
  })
})

describe('steward reports', () => {
  const body = (driverIds: number[], isPublished: boolean) => ({
    drivers: driverIds.map((driverId, i) => ({ driverId, penalty: i === 0 ? '5 places' : '', dropped: 0, isDisqualified: false })),
    video: '', description: 'They touched.', verdict: 'Too late on the brakes.', isPublished,
  })

  it('tell the drivers when it starts and ends, and the channel only when it ends', async () => {
    await choose(NEWS, 'report')
    const { id: raceId, driverIds } = await addRace()
    const [first, second, third] = driverIds
    await listen(SPEEDY, first, ['investigation', 'report'])
    await listen('100000000000000001', second, ['investigation', 'report'])

    const { id } = (await api.call('POST', `/api/races/${raceId}/reports`, { drivers: [{ driverId: first }] }, boss)).body
    expect(await pending()).toMatchObject([{ kind: 'investigation', subjectId: id, driverId: first }])
    await deliver(JPEG)
    expect(api.messages).toMatchObject([{ to: 'speedy', file: 'picture.jpg', embeds: [{ title: expect.stringMatching(/^Under investigation: Test Grand Prix/), color: ORANGE, url: `https://site.test/league/races/${raceId}` }] }])

    // Only who is new in it hears about it.
    await api.call('PUT', `/api/reports/${id}`, body([first, second, third], false), boss)
    await api.call('PUT', `/api/reports/${id}`, body([first, second, third], false), boss)
    await deliver()
    expect(api.messages.slice(1)).toMatchObject([{ to: 'boss' }])
    // Nothing that only the stewards may know.
    expect(JSON.stringify(api.messages)).not.toMatch(/5 places|touched|brakes/)

    api.messages.length = 0
    expect((await api.call('PUT', `/api/reports/${id}`, body([first, second, third], true), boss)).status).toBe(204)
    await deliver()
    const [inChannel, ...own] = api.messages
    expect(inChannel).toMatchObject({ channel: 'website-news', embeds: [{ color: RED, url: `https://site.test/league/reports/${id}`, description: expect.stringMatching(/^\*\*Penalty\*\*\n[^\n]+: 5 places$/) }] })
    expect(own.map((m) => [m.to, m.embeds[0].description, m.embeds[0].image, m.embeds[0].color]).sort()).toEqual([['boss', '**Investigation concluded**', undefined, GREEN], ['speedy', 'Your penalty: **5 places**', undefined, RED]])

    // Without any penalty it is the same for everyone.
    api.messages.length = 0
    const other = (await api.call('POST', `/api/races/${raceId}/reports`, { drivers: [{ driverId: first }, { driverId: second }] }, boss)).body.id
    await deliver()
    api.messages.length = 0
    const clean = body([first, second], true)
    await api.call('PUT', `/api/reports/${other}`, { ...clean, drivers: clean.drivers.map((d) => ({ ...d, penalty: '' })) }, boss)
    await deliver(JPEG)
    expect(api.messages.map((m) => m.to ?? m.channel).sort()).toEqual(['boss', 'speedy', 'website-news'])
    for (const m of api.messages) expect(m.embeds[0]).toMatchObject({ description: expect.stringMatching(/^\*\*No further action\*\*\n.+, .+$/), color: GREEN })

    await api.call('PUT', `/api/reports/${id}`, body([first, second], true), boss)
    await api.call('PUT', `/api/reports/${id}`, body([first, second], false), boss)
    await api.call('PUT', `/api/reports/${id}`, body([first, second], true), boss)
    expect(await pending()).toEqual([])
  })
})

describe('private messages', () => {
  it('are only for confirmed drivers, and off at first', async () => {
    const rookie = await api.signIn(ROOKIE)
    const me = async () => (await api.call('GET', '/api/me', undefined, rookie)).body.notifications
    expect(await me()).toBeNull()
    expect((await api.call('PUT', '/api/me/notifications', { article: true, results: true, investigation: true, report: true }, rookie)).status).toBe(409)
    expect((await api.call('POST', '/api/me/notifications/test', undefined, rookie)).status).toBe(409)

    const { drivers } = await league()
    await api.env.DB.prepare("INSERT INTO claims (user_id, driver_id, status, created_at) SELECT id, ?, 'provisional', 0 FROM users WHERE discord_id = ?").bind(drivers.at(-1)!.id, ROOKIE).run()
    expect(await me()).toBeNull()
    await api.env.DB.prepare("UPDATE claims SET status = 'confirmed' WHERE driver_id = ?").bind(drivers.at(-1)!.id).run()
    expect(await me()).toEqual({ article: false, progress: false, results: false, investigation: false, report: false, isBlocked: false })

    api.env.DISCORD_BOT_TOKEN = undefined
    expect(await me()).toBeNull()
  })

  it('about an article go to the drivers in it', async () => {
    await choose(null)
    const { drivers } = await league()
    await listen(SPEEDY, drivers[0].id, ['article'])
    const [about, other] = [await add(), await add()]
    await edit(other, true)
    await edit(about, true, { text: 'Well driven.', about: [{ type: 'driver', id: drivers[0].id }] })
    await deliver()
    expect(api.messages).toMatchObject([{ to: 'speedy', embeds: [{ url: `https://site.test/league/articles/${about}`, description: '**There is a new article about you.**\nWell driven.' }] }])
  })

  it('tell on the site when Discord refuses them, and are not tried again', async () => {
    const { drivers } = await league()
    const rookie = await listen(ROOKIE, drivers[1].id, ['article'])
    const id = await add()
    await edit(id, true, { about: [{ type: 'driver', id: drivers[1].id }] })
    await deliver()
    expect(await api.env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE sent_at IS NULL AND failed_at IS NULL').first()).toEqual({ n: 0 })
    expect((await api.call('GET', '/api/me', undefined, rookie)).body.notifications).toMatchObject({ article: true, isBlocked: true })
    expect((await api.call('POST', '/api/me/notifications/test', undefined, rookie)).status).toBe(502)
    expect((await api.call('POST', '/api/me/notifications/test', undefined, rookie)).status).toBe(429)
  })

  it('can be tried out', async () => {
    const { drivers } = await league()
    const speedy = await listen(SPEEDY, drivers[0].id, [])
    expect((await api.call('POST', '/api/me/notifications/test', undefined, speedy)).status).toBe(204)
    expect(api.messages).toMatchObject([{ to: 'speedy', embeds: [{ title: 'This works!' }] }])
  })
})

describe('with more servers', () => {
  it('news goes to the channel of each, and one that fails does not stop the other', async () => {
    await save(GROUP, { article: NEWS })
    await save(OTHER, { article: OTHER_NEWS, results: OTHER_NEWS })
    await edit(await add(), true, { title: 'For all' })
    expect((await pending()).map((m) => m.server).sort()).toEqual(['Another server', 'Test group'])
    await api.env.DB.prepare("UPDATE discord_channels SET channel_id = '300000000000000006' WHERE server_id = ? AND event = 'article'").bind(GROUP).run()
    await deliver()
    await deliver()
    expect(api.messages).toMatchObject([{ channel: 'news', embeds: [{ title: 'For all' }] }])

    // After an admin repaired it, without posting it twice in the other one.
    await save(GROUP, { article: NEWS })
    await api.env.DB.prepare('UPDATE messages SET created_at = 1000 WHERE sent_at IS NULL AND failed_at IS NULL').run()
    await api.runSchedule()
    expect(api.messages.map((m) => m.channel)).toEqual(['news', 'website-news'])

    const { id, driverIds } = await addRace(4)
    await setResults(id, driverIds.slice(0, 5))
    expect(await pending()).toMatchObject([{ kind: 'results', server: 'Another server' }])
    await deliver()
  })

  it('one that removed the bot is still shown, until an admin removes it', async () => {
    await api.env.DB.batch([
      api.env.DB.prepare("INSERT INTO discord_servers (id, name) VALUES ('77', 'Old server')"),
      api.env.DB.prepare("INSERT INTO discord_channels (server_id, event, channel_id) VALUES ('77', 'article', '78')"),
    ])
    expect((await settings()).servers.map((s) => [s.name, s.isHere])).toEqual([['Another server', true], ['Test group', true], ['Old server', false]])
    expect((await leave('77')).status).toBe(204)
    expect((await settings()).servers).toHaveLength(2)
  })

  it('the bot can leave one, with everything that was waiting for it', async () => {
    await save(GROUP, { article: NEWS })
    await save(OTHER, { article: OTHER_NEWS })
    await edit(await add(), true)
    expect(await pending()).toHaveLength(2)
    expect((await leave(OTHER)).status).toBe(204)
    expect((await settings()).servers.map((s) => s.name)).toEqual(['Test group'])
    expect(await pending()).toMatchObject([{ server: 'Test group' }])
    await deliver()
    expect(api.messages).toMatchObject([{ channel: 'website-news' }])
    expect((await save(OTHER, { article: OTHER_NEWS })).status).toBe(409)
  })
})
