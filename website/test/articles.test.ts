import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Article, ArticleSummary } from '../shared/articles'
import type { LeagueData } from '../shared/league'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))

let api: Api
let boss: string
let data: LeagueData

const list = async (): Promise<ArticleSummary[]> => (await api.call('GET', '/api/articles')).body
const drafts = async (): Promise<ArticleSummary[]> => (await api.call('GET', '/api/drafts', undefined, boss)).body
const add = async (title = 'News') => (await api.call('POST', '/api/articles', { title }, boss)).body.id as number
const draft = async (id: number): Promise<Article> => (await api.call('GET', `/api/drafts/${id}`, undefined, boss)).body
const edit = async (id: number, body: object) => api.call('PUT', `/api/articles/${id}`, { title: 'News', text: 'Some **text**.', about: [], revision: (await draft(id)).revision, ...body }, boss)
const remove = (id: number) => api.call('DELETE', `/api/articles/${id}`, undefined, boss)

beforeAll(async () => {
  api = await startApi()
  boss = await api.signIn(BOSS)
  data = (await api.call('GET', '/api/league')).body
})
afterAll(() => api.stop())

describe('articles', () => {
  it('are only for editors until they are published', async () => {
    const id = await add('Secret title')
    expect((await edit(id, { title: 'Secret title' })).status).toBe(204)
    expect(await list()).toEqual([])
    expect((await api.call('GET', `/api/articles/${id}`)).status).toBe(404)
    expect((await api.call('GET', `/api/articles/${id}`, undefined, boss)).status).toBe(404)
    expect((await drafts()).map((a) => [a.id, a.title, a.intro])).toEqual([[id, 'Secret title', 'Some text.']])

    expect((await edit(id, { isPublished: true })).status).toBe(204)
    const { publishedAt } = (await list())[0]
    expect(publishedAt).toBeGreaterThan(0)
    expect((await api.call('GET', `/api/articles/${id}`)).body).toMatchObject({ title: 'News', text: 'Some **text**.', authorDriverId: null, publishedAt })
    expect(await drafts()).toEqual([])

    // A correction keeps the date.
    await api.env.DB.prepare('UPDATE articles SET published_at = 1000 WHERE id = ?').bind(id).run()
    await edit(id, { text: 'Better', isPublished: true })
    expect((await list())[0]).toMatchObject({ intro: 'Better', publishedAt: 1000 })

    await edit(id, { isPublished: false })
    expect(await list()).toEqual([])
    expect((await remove(id)).status).toBe(204)
    expect((await remove(id)).status).toBe(404)
  })

  it('have the newest one first, and never travel with the data of the league', async () => {
    const [a, b] = [await add(), await add()]
    for (const id of [b, a]) await edit(id, { isPublished: true })
    await api.env.DB.prepare('UPDATE articles SET published_at = 5000 WHERE id = ?').bind(b).run()
    expect((await list()).map((x) => x.id)).toEqual([a, b])
    expect(JSON.stringify((await api.call('GET', '/api/league')).body)).not.toContain('Some **text**')
    for (const id of [a, b]) await remove(id)
  })

  it('can be about several things, and stay when one of those is deleted', async () => {
    const id = await add()
    const race = { type: 'race', id: data.races[0].id }
    const { seasonId } = data.races[1]
    const { driverId } = data.entries.find((e) => e.seasonId === seasonId)!
    const { id: reportId } = (await api.call('POST', `/api/races/${data.races[1].id}/reports`, { drivers: [{ driverId }] }, boss)).body
    const others = [{ type: 'season', id: data.seasons[0].id }, { type: 'driver', id: data.drivers[0].id }, { type: 'driver', id: data.drivers[1].id }, { type: 'report', id: reportId }]
    expect((await edit(id, { about: [race, ...others, race], isPublished: true })).status).toBe(204)
    expect((await list())[0].about).toHaveLength(5)
    expect((await list())[0].about).toEqual(expect.arrayContaining([race, ...others]))

    // What is refused leaves everything as it was.
    expect((await edit(id, { title: 'Other', about: [{ type: 'driver', id: 999999 }] })).status).toBe(409)
    expect((await edit(id, { about: [], revision: 1 })).status).toBe(409)
    for (const about of [undefined, 'x', [1], [{ type: 'team', id: 1 }], [{ type: 'race' }], Array(51).fill(race)]) expect((await edit(id, { about })).status).toBe(400)
    expect(await draft(id)).toMatchObject({ title: 'News', about: { length: 5 } })

    expect((await api.call('DELETE', `/api/races/${race.id}`, undefined, boss)).status).toBe(204)
    expect((await list())[0]).toMatchObject({ id, about: { length: 4 } })
    expect((await edit(id, { about: [others[1]], isPublished: true })).status).toBe(204)
    expect((await list())[0].about).toEqual([others[1]])
    await remove(id)
    expect(await api.env.DB.prepare('SELECT COUNT(*) AS n FROM article_subjects').first('n')).toBe(0)
  })

  it('refuse what makes no sense, and work that would undo that of someone else', async () => {
    expect((await api.call('POST', '/api/articles', { title: ' ' }, boss)).status).toBe(400)
    const id = await add()
    for (const body of [{ title: '' }, { title: 'x'.repeat(121) }, { text: 'x'.repeat(30_001) }, { text: ' ', isPublished: true }, { revision: null }]) expect((await edit(id, body)).status).toBe(400)
    const { revision } = await draft(id)
    expect((await edit(id, { text: 'First', revision })).status).toBe(204)
    expect((await edit(id, { text: 'Second', revision })).status).toBe(409)
    expect((await draft(id)).text).toBe('First')
    expect((await api.call('PUT', '/api/articles/999999', { title: 'x', text: 'x', about: [], revision: 1 }, boss)).status).toBe(404)
    await remove(id)
  })

  it('can have a picture', async () => {
    const id = await add()
    const set = (image: Uint8Array) => api.call('PUT', `/api/articles/${id}/picture`, image, boss)
    const { version } = (await set(PNG)).body
    expect((await draft(id)).pictureVersion).toBe(version)
    const picture = await api.send(`/api/pictures/${version}`)
    expect([picture.status, picture.headers.get('Content-Type'), picture.headers.get('X-Content-Type-Options')]).toEqual([200, 'image/png', 'nosniff'])
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(PNG)

    expect((await set(new TextEncoder().encode('<svg onload="alert(1)"/>'))).status).toBe(400)
    expect((await set(new Uint8Array(1_000_001))).status).toBe(413)
    expect((await api.call('DELETE', `/api/articles/${id}/picture`, undefined, boss)).status).toBe(204)
    expect((await draft(id)).pictureVersion).toBeNull()

    await set(PNG)
    await remove(id)
    expect((await api.send(`/api/pictures/${version}`)).status).toBe(404)
  })

  it('only name the author when that is a confirmed driver', async () => {
    const id = await add()
    await edit(id, { isPublished: true })
    const me = (await api.call('GET', '/api/me', undefined, boss)).body
    const driverId = data.drivers[0].id
    await api.env.DB.prepare("INSERT INTO claims (user_id, driver_id, status, created_at) SELECT id, ?, 'provisional', 0 FROM users WHERE discord_id = ?").bind(driverId, BOSS).run()
    const article = async () => (await api.call('GET', `/api/articles/${id}`)).body
    expect((await article()).authorDriverId).toBeNull()
    await api.env.DB.prepare("UPDATE claims SET status = 'confirmed'").run()
    expect((await article()).authorDriverId).toBe(driverId)
    expect(JSON.stringify(await article())).not.toContain(me.name)
  })
})
