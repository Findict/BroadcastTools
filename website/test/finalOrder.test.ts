import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { applyOrder, findOrderError, isOutdated, setDisqualified, suggestOrder, type OrderChange, type OrderRow, type Place } from '../shared/finalOrder'
import type { LeagueData, Result } from '../shared/league'
import { League } from '../shared/standings'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'

/** Drivers in the order on track. A negative number is a driver who did not finish. */
const onTrack = (...ids: number[]) => ids.map((id, i) => ({ driverId: Math.abs(id), position: i + 1, status: id < 0 ? ('dnf' as const) : ('finished' as const) }))

/** What is stored when the stewards give this order to these results. */
const stored = (track: ReturnType<typeof onTrack>, order: number[], disqualified: number[] = []): OrderRow[] =>
  order.map((driverId, i) => {
    const r = track.find((t) => t.driverId === driverId)!
    return { driverId, place: i + 1, isDisqualified: disqualified.includes(driverId), trackPosition: r.position, trackStatus: r.status }
  })

const drivers = (places: Place[]) => places.map((p) => p.driverId)
const places = (order: number[], disqualified: number[] = []): Place[] => order.map((driverId) => ({ driverId, isDisqualified: disqualified.includes(driverId) }))

describe('the rules of a final order', () => {
  const track = onTrack(1, 2, 3, 4, -5, -6)
  const current = track.map((r) => ({ ...r, trackPosition: r.position, isDisqualified: false }))

  it('gives the positions of the stewards', () => {
    const rows = stored(track, [2, 3, 1, 4, 6, 5])
    expect(drivers(applyOrder(track, rows))).toEqual([2, 3, 1, 4, 6, 5])
    expect(isOutdated(track, rows)).toBe(false)
    expect(drivers(applyOrder(track, []))).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('keeps a position that is unknown', () => {
    const gap = track.map((r) => ({ ...r, position: r.position > 2 ? r.position + 1 : r.position }))
    expect(applyOrder(gap, stored(gap, [2, 3, 1, 4, 5, 6])).map((p) => p.position)).toEqual([1, 2, 4, 5, 6, 7])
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
    expect(findOrderError(track, places([4, 3, 2, 1, 6, 5]))).toBeNull()
    for (const order of [[1, 2, 3, 4, 5], [1, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 7], [1, 2, 3, 5, 4, 6]]) expect(findOrderError(track, places(order))).not.toBeNull()
    // Behind whoever did not finish, and never ahead of them.
    expect(findOrderError(track, places([2, 3, 4, 5, 6, 1], [1]))).toBeNull()
    expect(findOrderError(track, places([2, 3, 4, 6, 5, 1], [1, 5]))).toBeNull()
    expect(findOrderError(track, places([2, 3, 4, 1, 5, 6], [1]))).not.toBeNull()
    expect(findOrderError(track, places([2, 3, 4, 5, 6, 1]))).not.toBeNull()
  })

  it('suggests where drivers end up', () => {
    const suggest = (...dropped: [number, number][]) => drivers(suggestOrder(current, new Map(dropped.map(([id, n]) => [id, { dropped: n }]))))
    expect(suggest([1, 2])).toEqual([2, 3, 1, 4, 5, 6])
    expect(suggest([1, 1], [2, 1])).toEqual([3, 1, 2, 4, 5, 6])
    expect(suggest([3, -2])).toEqual([3, 1, 2, 4, 5, 6])
    // Never behind someone who didn't finish, and whoever didn't finish stays.
    expect(suggest([1, 50], [5, 1])).toEqual([2, 3, 4, 1, 5, 6])
    expect(suggest([1, 0])).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('puts whoever is disqualified behind everyone else, and back again', () => {
    const suggest = (from: typeof current, ...changes: [number, OrderChange][]) => suggestOrder(from, new Map(changes))
    expect(suggest(current, [1, { dropped: 0, isDisqualified: true }], [2, { dropped: 1 }])).toEqual(places([3, 2, 4, 5, 6, 1], [1]))
    expect(suggest(current, [5, { dropped: 0, isDisqualified: true }])).toEqual(places([1, 2, 3, 4, 6, 5], [5]))

    const without = setDisqualified(current, 2, true)
    expect(drivers(without)).toEqual([1, 3, 4, 5, 6, 2])
    expect(suggest(without, [2, { dropped: 0, isDisqualified: false }])).toEqual(places([1, 2, 3, 4, 5, 6]))
    // Nothing that was asked, so nothing changes.
    expect(suggest(without, [2, { dropped: 0 }], [1, { dropped: 0 }])).toEqual(places([1, 3, 4, 5, 6, 2], [2]))
  })

  it('keeps a disqualification when the results are corrected', () => {
    const rows = stored(track, [2, 3, 4, 5, 6, 1], [1])
    expect(applyOrder(track, rows).at(-1)).toEqual({ driverId: 1, isDisqualified: true, position: 6 })
    // Someone new, right behind the one who is disqualified.
    expect(drivers(applyOrder(onTrack(1, 7, 2, 3, 4, -5, -6), rows))).toEqual([2, 3, 4, 7, 5, 6, 1])
    expect(drivers(applyOrder(onTrack(2, 3, 4, -1, -5, -6), rows))).toEqual([2, 3, 4, 5, 6, 1])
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
  const setOrder = (order: number[], seen: number[]) => api.call('PUT', `/api/races/${raceId}/order`, { order: places(order), seen: places(seen) }, boss)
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
    expect((await edit({ isPublished: false, order: places(swapped()), seen: places(ids) })).status).toBe(204)
    expect(await getOrder()).toEqual(ids)

    // Without a right order, nothing at all is published.
    expect((await edit({ isPublished: true })).status).toBe(400)
    expect((await edit({ isPublished: true, order: places(swapped()), seen: places(swapped()) })).status).toBe(409)
    expect((await load()).reports[0].isDraft).toBe(true)

    expect((await edit({ isPublished: true, order: places(swapped()), seen: places(ids) })).status).toBe(204)
    expect(await getOrder()).toEqual(swapped())
    expect((await edit({ isPublished: false, order: places(ids), seen: places(swapped()) })).status).toBe(204)
    expect(await getOrder()).toEqual(ids)
    expect((await api.call('DELETE', `/api/reports/${id}`, undefined, boss)).status).toBe(204)
  })

  it('gives no points to someone who is disqualified', async () => {
    const before = await league()
    const fastest = { ...track[0], fastestLap: true }
    await saveResults([fastest, ...track.slice(1).map((r) => ({ ...r, fastestLap: false }))])
    const order = places([...ids.slice(1), ids[0]], [ids[0]])
    const put = (body: object) => api.call('PUT', `/api/races/${raceId}/order`, body, boss)
    expect((await put({ order: places(ids, [ids[0]]), seen: places(ids) })).status).toBe(400)
    expect((await put({ order, seen: places(ids) })).status).toBe(204)

    const after = await league()
    expect(after.getResults(raceId).at(-1)).toMatchObject({ driverId: ids[0], isDisqualified: true, points: 0, position: track.at(-1)!.position, trackPosition: 1 })
    expect(after.getResults(raceId)[0]).toMatchObject({ driverId: ids[1], position: 1, isDisqualified: false })
    expect(after.getCareer(ids[0])!.wins).toBe(before.getCareer(ids[0])!.wins - 1)

    // The same order, but not disqualified, is another one.
    expect((await put({ order: places(ids), seen: places([...ids.slice(1), ids[0]]) })).status).toBe(409)
    expect((await put({ order: places(ids), seen: order })).status).toBe(204)
    expect((await load()).finalPositions).toEqual([])
  })

  it('goes away with the race', async () => {
    await setOrder(swapped(), ids)
    expect((await api.call('DELETE', `/api/races/${raceId}`, undefined, boss)).status).toBe(204)
    expect((await load()).finalPositions).toEqual([])
    expect((await setOrder(ids, ids)).status).toBe(404)
  })
})
