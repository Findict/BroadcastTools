import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { LeagueData, Report } from '../shared/league'
import { League } from '../shared/standings'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'

let api: Api
let boss: string
let raceId: number
/** In finishing order. */
let drivers: number[]

const league = async (): Promise<LeagueData> => (await api.call('GET', '/api/league')).body
const start = async (...ids: number[]) => (await api.call('POST', `/api/races/${raceId}/reports`, { drivers: ids.map((driverId) => ({ driverId })) }, boss)).body.id as number
/** The order that counts at this moment. */
const getOrder = async () => new League(await league(), '2027-01-01 00:00:00').getResults(raceId).map((r) => ({ driverId: r.driverId, isDisqualified: r.isDisqualified }))
/** Leaves the order of the race as it is, unless the body says otherwise. */
const edit = async (id: number, body: object) => {
  const seen = await getOrder()
  return api.call('PUT', `/api/reports/${id}`, { order: seen, seen, ...body }, boss)
}
const read = async (): Promise<Report[]> => (await api.call('GET', `/api/races/${raceId}/reports`)).body
const remove = (id: number) => api.call('DELETE', `/api/reports/${id}`, undefined, boss)
const result = async (driverId: number) => new League(await league(), '2027-01-01 00:00:00').getResults(raceId).find((r) => r.driverId === driverId)!

const secrets = { video: 'https://youtu.be/dQw4w9WgXcQ', description: 'Secret contact in turn one', verdict: 'Secret verdict' }

beforeAll(async () => {
  api = await startApi()
  boss = await api.signIn(BOSS)
  const { races, results } = await league()
  raceId = races.find((r) => results.filter((x) => x.raceId === r.id).length > 8)!.id
  drivers = results.filter((r) => r.raceId === raceId).map((r) => r.driverId)
})
afterAll(() => api.stop())

describe('steward reports', () => {
  it('start as an investigation, of which visitors only see the drivers', async () => {
    const id = await start(drivers[0], drivers[1])
    expect((await edit(id, { ...secrets, drivers: [{ driverId: drivers[0], penalty: 'Secret penalty', dropped: 2 }, { driverId: drivers[1] }] })).status).toBe(204)

    const data = await league()
    expect(data.reports).toEqual([{ id, raceId, isDraft: true, drivers: [{ driverId: drivers[0], penalty: null }, { driverId: drivers[1], penalty: null }] }])
    expect(JSON.stringify(data)).not.toMatch(/secret|dQw4w9WgXcQ/i)
    expect(await read()).toEqual([])
    expect((await api.call('GET', `/api/reports/${id}`)).status).toBe(401)
    expect((await api.call('GET', `/api/reports/${id}`, undefined, boss)).body).toMatchObject({ description: secrets.description, publishedAt: null })
    expect(await result(drivers[0])).toMatchObject({ isInvestigated: true, penalties: [] })
    expect(await result(drivers[2])).toMatchObject({ isInvestigated: false, penalties: [] })
    expect((await remove(id)).status).toBe(204)
    expect((await league()).reports).toEqual([])
  })

  it('show their penalties once they are published, and are a draft again after that', async () => {
    const [a, b] = [await start(drivers[0], drivers[1]), await start(drivers[0])]
    const first = { ...secrets, isPublished: true, drivers: [{ driverId: drivers[0], penalty: '5 seconds', dropped: 1 }, { driverId: drivers[1], penalty: null }] }
    expect((await edit(a, first)).status).toBe(204)
    expect((await edit(b, { ...first, drivers: [{ driverId: drivers[0], penalty: 'Drive-through' }] })).status).toBe(204)

    expect(await result(drivers[0])).toMatchObject({ isInvestigated: false, penalties: [{ reportId: a, text: '5 seconds' }, { reportId: b, text: 'Drive-through' }] })
    expect(await result(drivers[1])).toMatchObject({ isInvestigated: false, penalties: [] })
    const [report] = await read()
    expect(report).toMatchObject({ id: a, videoId: 'dQw4w9WgXcQ', verdict: secrets.verdict, drivers: [{ driverId: drivers[0], penalty: '5 seconds', dropped: 1 }, { driverId: drivers[1], penalty: null, dropped: 0 }] })

    // A correction doesn't make it a new one.
    await edit(a, { ...first, verdict: 'Better words' })
    expect((await read())[0]).toMatchObject({ verdict: 'Better words', publishedAt: report.publishedAt })

    expect((await remove(a)).status).toBe(409)
    expect((await edit(a, { ...first, isPublished: false })).status).toBe(204)
    expect((await read()).map((r) => r.id)).toEqual([b])
    expect(await result(drivers[0])).toMatchObject({ isInvestigated: true, penalties: [{ reportId: b, text: 'Drive-through' }] })
    await edit(b, { drivers: [{ driverId: drivers[0] }] })
    for (const id of [a, b]) expect((await remove(id)).status).toBe(204)
  })

  it('keep a disqualification, with a penalty that says so', async () => {
    const id = await start(drivers[0], drivers[1])
    await edit(id, { drivers: [{ driverId: drivers[0], dropped: 3, isDisqualified: true }, { driverId: drivers[1], penalty: 'Sent home', isDisqualified: true }] })
    expect((await api.call('GET', `/api/reports/${id}`, undefined, boss)).body.drivers).toEqual([
      { driverId: drivers[0], penalty: 'Disqualified', dropped: 0, isDisqualified: true },
      { driverId: drivers[1], penalty: 'Sent home', dropped: 0, isDisqualified: true },
    ])
    await remove(id)
  })

  it('refuse what makes no sense', async () => {
    const id = await start(drivers[0])
    const { entries, races } = await league()
    const seasonId = races.find((r) => r.id === raceId)!.seasonId
    const outsider = entries.find((e) => !entries.some((x) => x.seasonId === seasonId && x.driverId === e.driverId))!.driverId
    const wrong = [
      { drivers: [] },
      { drivers: [{ driverId: outsider }] },
      { drivers: [{ driverId: drivers[0] }, { driverId: drivers[0] }] },
      { drivers: [{ driverId: drivers[0], penalty: 'x'.repeat(33) }] },
      { drivers: [{ driverId: drivers[0], dropped: -1 }] },
      { drivers: [{ driverId: drivers[0] }], video: 'https://evil.test/video' },
      { drivers: [{ driverId: drivers[0] }], description: 'No verdict yet', isPublished: true },
    ]
    for (const body of wrong) expect((await edit(id, body)).status, JSON.stringify(body)).toBe(400)
    expect((await api.call('POST', `/api/races/${raceId}/reports`, { drivers: [] }, boss)).status).toBe(400)
    expect((await api.call('POST', '/api/races/999999/reports', { drivers: [{ driverId: 1 }] }, boss)).status).toBe(404)
    await remove(id)
  })

  it('stay when the results are saved again, and go with the race', async () => {
    const id = await start(drivers[0])
    const results = (await league()).results.filter((r) => r.raceId === raceId)
    expect((await api.call('PUT', `/api/races/${raceId}/results`, { results }, boss)).status).toBe(204)
    expect((await league()).reports.map((r) => r.id)).toEqual([id])
    expect((await api.call('DELETE', `/api/races/${raceId}`, undefined, boss)).status).toBe(204)
    expect((await league()).reports).toEqual([])
    expect((await api.call('GET', `/api/reports/${id}`, undefined, boss)).status).toBe(404)
  })
})
