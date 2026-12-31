import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { applyOrder, findOrderError, isOutdated, suggestOrder, type OrderRow } from '../shared/finalOrder'
import type { LeagueData, Result } from '../shared/league'
import { League } from '../shared/standings'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'

/** Drivers in the order on track. A negative number is a driver who did not finish. */
const onTrack = (...ids: number[]) => ids.map((id, i) => ({ driverId: Math.abs(id), position: i + 1, status: id < 0 ? ('dnf' as const) : ('finished' as const) }))

/** What is stored when the stewards give this order to these results. */
const stored = (track: ReturnType<typeof onTrack>, order: number[]): OrderRow[] =>
  order.map((driverId, i) => {
    const r = track.find((t) => t.driverId === driverId)!
    return { driverId, place: i + 1, trackPosition: r.position, trackStatus: r.status }
  })

const drivers = (positions: Map<number, number>) => [...positions].sort((a, b) => a[1] - b[1]).map(([id]) => id)

describe('the rules of a final order', () => {
  const track = onTrack(1, 2, 3, 4, -5, -6)

  it('gives the positions of the stewards', () => {
    const rows = stored(track, [2, 3, 1, 4, 6, 5])
    expect(drivers(applyOrder(track, rows))).toEqual([2, 3, 1, 4, 6, 5])
    expect(isOutdated(track, rows)).toBe(false)
    expect(drivers(applyOrder(track, []))).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('keeps a position that is unknown', () => {
    const gap = track.map((r) => ({ ...r, position: r.position > 2 ? r.position + 1 : r.position }))
    expect([...applyOrder(gap, stored(gap, [2, 3, 1, 4, 5, 6])).values()]).toEqual([1, 2, 4, 5, 6, 7])
  })

  it('still makes sense after the results are corrected', () => {
    const rows = stored(track, [2, 3, 1, 4, 5, 6])
    const gone = onTrack(1, 3, 4, -5, -6)
    expect(drivers(applyOrder(gone, rows))).toEqual([3, 1, 4, 5, 6])
    const added = onTrack(1, 7, 2, 3, 4, -5, -6)
    expect(drivers(applyOrder(added, rows))).toEqual([2, 3, 1, 7, 4, 5, 6])
    expect(drivers(applyOrder(onTrack(7, 1, 2, 3, 4, -5, -6), rows))[0]).toBe(7)
    const retired = onTrack(1, 3, 4, -2, -5, -6)
    expect(drivers(applyOrder(retired, rows))).toEqual([3, 1, 4, 2, 5, 6])
    for (const other of [gone, added, retired]) expect(isOutdated(other, rows)).toBe(true)
  })

  it('refuses an order that is not possible', () => {
    expect(findOrderError(track, [4, 3, 2, 1, 6, 5])).toBeNull()
    for (const order of [[1, 2, 3, 4, 5], [1, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 7], [1, 2, 3, 5, 4, 6]]) expect(findOrderError(track, order)).not.toBeNull()
  })

  it('suggests where drivers end up', () => {
    const suggest = (...dropped: [number, number][]) => suggestOrder(track, new Map(dropped))
    expect(suggest([1, 2])).toEqual([2, 3, 1, 4, 5, 6])
    expect(suggest([1, 1], [2, 1])).toEqual([3, 1, 2, 4, 5, 6])
    expect(suggest([3, -2])).toEqual([3, 1, 2, 4, 5, 6])
    // Never behind someone who didn't finish, and whoever didn't finish stays.
    expect(suggest([1, 50], [5, 1])).toEqual([2, 3, 4, 1, 5, 6])
    expect(suggest([1, 0])).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('the final order of a race', () => {
  let api: Api
  let boss: string
  let raceId: number
  let track: Result[]
  let ids: number[]

  const load = async (): Promise<LeagueData> => (await api.call('GET', '/api/league')).body
  const league = async () => new League(await load(), '2027-01-01 00:00:00')
  const getOrder = async () => (await league()).getResults(raceId).map((r) => r.driverId)
  const setOrder = (order: number[], seen: number[]) => api.call('PUT', `/api/races/${raceId}/order`, { order, seen }, boss)
  const saveResults = (results: Result[]) => api.call('PUT', `/api/races/${raceId}/results`, { results }, boss)

  beforeAll(async () => {
    api = await startApi()
    boss = await api.signIn(BOSS)
    const { races, results } = await load()
    raceId = races.find((r) => results.filter((x) => x.raceId === r.id && x.status === 'finished').length > 8)!.id
    track = results.filter((r) => r.raceId === raceId).sort((a, b) => a.position - b.position)
    ids = track.map((r) => r.driverId)
  })
  afterAll(() => api.stop())
  beforeEach(async () => {
    expect((await saveResults(track)).status).toBe(204)
    expect((await setOrder(ids, await getOrder())).status).toBe(204)
  })

  const swapped = () => [ids[1], ids[0], ...ids.slice(2)]

  it('counts for the points, and keeps the result on track', async () => {
    const before = await league()
    const points = (l: League, driverId: number) => l.getResults(raceId).find((r) => r.driverId === driverId)!.points
    expect((await setOrder(swapped(), ids)).status).toBe(204)
    const data = await load()
    const after = new League(data, '2027-01-01 00:00:00')

    expect(data.results.filter((r) => r.raceId === raceId).sort((a, b) => a.position - b.position).map((r) => r.driverId)).toEqual(ids)
    expect(data.finalPositions).toHaveLength(ids.length)
    expect(data.ordersToCheck).toEqual([])
    expect(after.getResults(raceId).slice(0, 2).map((r) => [r.driverId, r.position, r.trackPosition])).toEqual([[ids[1], 1, 2], [ids[0], 2, 1]])
    expect(points(after, ids[1])).toBeGreaterThan(points(before, ids[1]))
    expect(after.getCareer(ids[1])!.wins).toBe(before.getCareer(ids[1])!.wins + 1)
    expect(after.getCareer(ids[0])!.wins).toBe(before.getCareer(ids[0])!.wins - 1)
  })

  it('stores nothing when it is the order on track', async () => {
    await setOrder(swapped(), ids)
    expect((await setOrder(ids, swapped())).status).toBe(204)
    expect((await load()).finalPositions).toEqual([])
  })

  it('has to be checked when the results change after it', async () => {
    await setOrder(swapped(), ids)
    await saveResults(track)
    expect((await load()).ordersToCheck).toEqual([])

    await saveResults(track.filter((r) => r.driverId !== ids[2]))
    expect((await load()).ordersToCheck).toEqual([raceId])
    const now = await getOrder()
    expect(now).toEqual(swapped().filter((id) => id !== ids[2]))
    // The same order again tells that it is right.
    expect((await setOrder(now, now)).status).toBe(204)
    expect((await load()).ordersToCheck).toEqual([])
    expect(await getOrder()).toEqual(now)
  })

  it('is not replaced by someone who did not see the last one', async () => {
    await setOrder(swapped(), ids)
    expect((await setOrder([...ids].slice(0, 1), ids)).status).toBe(409)
    expect((await setOrder(swapped().slice(1), swapped())).status).toBe(400)
    expect(await getOrder()).toEqual(swapped())
  })

  it('is part of a report that everyone can read', async () => {
    const { id } = (await api.call('POST', `/api/races/${raceId}/reports`, { drivers: [{ driverId: ids[0] }] }, boss)).body
    const report = { drivers: [{ driverId: ids[0], penalty: '5 seconds', dropped: 1 }], description: 'Contact', verdict: 'Guilty' }
    const edit = (body: object) => api.call('PUT', `/api/reports/${id}`, { ...report, ...body }, boss)

    // A draft leaves the order alone, also when it is sent.
    expect((await edit({ isPublished: false, order: swapped(), seen: ids })).status).toBe(204)
    expect(await getOrder()).toEqual(ids)

    // Without a right order, nothing at all is published.
    expect((await edit({ isPublished: true })).status).toBe(400)
    expect((await edit({ isPublished: true, order: swapped(), seen: swapped() })).status).toBe(409)
    expect((await load()).reports[0].isDraft).toBe(true)

    expect((await edit({ isPublished: true, order: swapped(), seen: ids })).status).toBe(204)
    expect(await getOrder()).toEqual(swapped())
    expect((await edit({ isPublished: false, order: ids, seen: swapped() })).status).toBe(204)
    expect(await getOrder()).toEqual(ids)
    expect((await api.call('DELETE', `/api/reports/${id}`, undefined, boss)).status).toBe(204)
  })

  it('goes away with the race', async () => {
    await setOrder(swapped(), ids)
    expect((await api.call('DELETE', `/api/races/${raceId}`, undefined, boss)).status).toBe(204)
    expect((await load()).finalPositions).toEqual([])
    expect((await setOrder(ids, ids)).status).toBe(404)
  })
})
