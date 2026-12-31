import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { LeagueData } from '../shared/league'
import { SLOTS } from '../api/previews'
import { startApi, type Api } from './api'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

let api: Api
let boss: string
let data: LeagueData

const next = (id: number) => Array.from({ length: SLOTS }, (_, i) => id + i)
const slots = async () => (await api.call('GET', '/api/previews')).body as { articles: number[]; reports: number[] }

beforeAll(async () => {
  api = await startApi()
  boss = await api.signIn('100000000000000001')
  data = (await api.call('GET', '/api/league')).body
})
afterAll(() => api.stop())

const add = {
  articles: async () => (await api.call('POST', '/api/articles', { title: 'News' }, boss)).body.id as number,
  reports: async () => {
    const race = data.races.find((r) => !data.results.some((x) => x.raceId === r.id))!
    const { driverId } = data.entries.find((e) => e.seasonId === race.seasonId)!
    return (await api.call('POST', `/api/races/${race.id}/reports`, { drivers: [{ driverId }] }, boss)).body.id as number
  },
}
const publish = {
  articles: (id: number, isPublished = true, revision = 1) => api.call('PUT', `/api/articles/${id}`, { title: 'News', text: 'Text', about: [], revision, isPublished }, boss),
  reports: async (id: number, isPublished = true) => {
    const report = (await api.call('GET', `/api/reports/${id}`, undefined, boss)).body
    return api.call('PUT', `/api/reports/${id}`, { ...report, description: 'Contact', verdict: 'Nothing', isPublished, order: [], seen: [] }, boss)
  },
}

describe('previews of what was just published', () => {
  it('start with the first numbers when there is nothing yet', async () => {
    expect(await slots()).toEqual({ articles: next(1), reports: next(1) })
  })

  it.each(['articles', 'reports'] as const)('of %s are there from the moment everyone can read it', async (type) => {
    const first = await add[type]()
    const id = await add[type]()
    // A draft keeps its page, and there are always as many new ones after it.
    expect((await slots())[type]).toEqual([first, id, ...next(id + 1)])

    const set = (image: Uint8Array, to = id) => api.call('PUT', `/api/${type}/${to}/preview`, image, boss)
    const get = (method = 'GET') => api.send(`/api/previews/${type}/${id}`, { method })
    expect((await set(JPEG)).status).toBe(204)
    const hidden = await get()
    expect([hidden.status, hidden.headers.get('Location')]).toEqual([302, 'https://site.test/league/previews/site.jpg'])

    expect((await publish[type](id)).status).toBe(204)
    expect((await slots())[type]).toEqual([first, ...next(id + 1)])
    const picture = await get()
    expect([picture.status, picture.headers.get('Content-Type'), picture.headers.get('X-Content-Type-Options')]).toEqual([200, 'image/jpeg', 'nosniff'])
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(JPEG)
    expect((await get('HEAD')).status).toBe(200)

    const corrected = new Uint8Array([...JPEG, 4])
    await set(corrected)
    expect(new Uint8Array(await (await get()).arrayBuffer())).toEqual(corrected)

    expect((await set(PNG)).status).toBe(400)
    expect((await set(new Uint8Array(1_000_001))).status).toBe(413)
    expect((await set(JPEG, 999)).status).toBe(404)

    expect((await (type === 'articles' ? publish.articles(id, false, 2) : publish.reports(id, false))).status).toBe(204)
    expect((await get()).status).toBe(302)

    // A number is never used again, so the pages move on.
    expect((await api.call('DELETE', `/api/${type}/${id}`, undefined, boss)).status).toBe(204)
    expect((await slots())[type]).toEqual([first, ...next(id + 1)])
  })
})
