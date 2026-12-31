import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { LeagueData } from '../shared/league'
import { League } from '../shared/standings'
import { toLeagueTime } from '../shared/time'
import { startApi, type Api } from './api'
import expected from './broadcasting-app.json'

describe('with all seasons so far', () => {
  let api: Api
  let league: League

  beforeAll(async () => {
    api = await startApi()
    league = new League((await api.call('GET', '/api/league')).body, '2026-12-31 12:00:00')
  })
  afterAll(() => api.stop())

  it('has every season of the broadcasting app', () => {
    expect(league.seasons.map((s) => s.season.id).sort()).toEqual(expected.seasons.map((s) => s.id).sort())
  })

  it.each(expected.seasons)('gives the same standings as the broadcasting app for season $id', (season) => {
    const view = league.getSeason(season.id)!
    expect(view.races.map((r) => r.id)).toEqual(season.races)
    expect(view.drivers.map((d) => [d.driver.id, d.position, d.points, d.droppedPoints, d.results.length]).sort((a, b) => a[0] - b[0])).toEqual(season.drivers)
    expect(view.teams.map((t) => [t.team.id, t.position, t.points]).sort((a, b) => a[0] - b[0])).toEqual(season.teams)
  })

  it('marks exactly the results that are missing from the points', () => {
    for (const { drivers } of league.seasons) {
      for (const d of drivers) {
        const counted = d.results.filter((r) => !d.droppedRaceIds.has(r.raceId))
        expect(counted.reduce((total, r) => total + r.points, 0)).toBe(d.points)
      }
    }
  })

  it('gives the same careers as the broadcasting app', () => {
    const careers = expected.careers.map(({ id }) => {
      const c = league.getCareer(id)!
      return {
        id,
        races: c.results.length,
        titles: c.titles,
        wins: c.wins,
        podiums: c.podiums,
        fastestLaps: c.fastestLaps,
        retirements: c.retirements,
        points: c.points,
        averageFinish: c.averageFinish === null ? null : Number(c.averageFinish.toFixed(6)),
        bestResult: c.bestResult?.raceId ?? null,
        debut: c.debut?.raceId ?? null,
        bestSeason: c.bestSeason?.view.season.id ?? null,
        seasons: c.seasons.map((s) => s.view.season.id),
      }
    })
    expect(careers).toEqual(expected.careers)
  })
})

describe('standings', () => {
  const now = '2030-01-10 12:00:00'

  /** Three races of one season, with 10-6-4-3 points and 1 for the fastest lap. Each list has the drivers in finishing order. */
  function build(droppedRaces: number, races: number[][], fastestLap?: number, dates = ['2030-01-01', '2030-01-08', '2030-01-15']) {
    const data: LeagueData = {
      seasons: [{ id: 1, title: 'Test', shortName: 'T', droppedRaces }],
      races: dates.map((d, i) => ({ id: i + 1, seasonId: 1, title: `Race ${i + 1}`, roundNumber: i + 1, flagCode: null, laps: null, startTime: `${d} 19:00:00`, scoringTableId: 1 })),
      teams: [1, 2, 3, 4].map((id) => ({ id, seasonId: 1, name: `Team ${id}`, color: null, flagCode: null, logoId: null })),
      drivers: [1, 2, 3, 4].map((id) => ({ id, name: `Driver ${id}`, nickname: null, flagCode: null })),
      entries: [1, 2, 3, 4].map((id) => ({ seasonId: 1, driverId: id, driverNumber: id, teamId: id })),
      reports: [],
      finalPositions: [],
      ordersToCheck: [],
      results: races.flatMap((order, i) =>
        order.map((driverId, p) => ({ raceId: i + 1, driverId, position: p + 1, status: 'finished' as const, fastestLap: driverId === fastestLap, teamId: driverId })),
      ),
      scoringTables: [{ id: 1, name: 'Test', fastestLapPoints: 1, points: [10, 6, 4, 3] }],
      logos: [],
      site: { discordUrl: '', logoId: null },
    }
    return new League(data, now).seasons[0]
  }

  const driver = (view: ReturnType<typeof build>, id: number) => view.drivers.find((d) => d.driver.id === id)!

  it('counts the best results, not the first', () => {
    const view = build(1, [[2, 3, 4, 1], [1, 2, 3, 4], [1, 2, 3, 4]])
    expect(driver(view, 1)).toMatchObject({ points: 20, droppedPoints: 3, position: 1, droppedRaceIds: new Set([1]) })
    expect(driver(view, 2)).toMatchObject({ points: 16, position: 2 })
  })

  it('sees a missed race as the dropped one', () => {
    expect(driver(build(1, [[2, 3, 4], [2, 1, 3, 4], [1, 2, 3, 4]]), 1)).toMatchObject({ points: 16, droppedPoints: 0, droppedRaceIds: new Set() })
  })

  it('drops nothing yet as long as every result still counts', () => {
    const view = build(1, [[1, 2, 3, 4], [4, 2, 3, 1]])
    expect(driver(view, 1)).toMatchObject({ points: 13, droppedRaceIds: new Set() })
  })

  it('gives identical records the same position', () => {
    const view = build(0, [[1, 2], [2, 1]])
    expect([driver(view, 1).position, driver(view, 2).position, driver(view, 3).position]).toEqual([1, 1, 3])
  })

  it('adds the point for the fastest lap for driver and team', () => {
    const view = build(0, [[1, 2, 3, 4]], 1)
    expect(driver(view, 1).points).toBe(11)
    expect(view.teams.find((t) => t.team.id === 1)!.points).toBe(11)
  })

  it('knows how far a season is', () => {
    expect(build(0, [[1], [1]])).toMatchObject({ status: 'running', nextRace: { id: 3 } })
    expect(build(0, [[1], [1], [1]])).toMatchObject({ status: 'finished', nextRace: null })
    expect(build(0, [], undefined, ['2030-02-01'])).toMatchObject({ status: 'upcoming', nextRace: { id: 1 } })
    expect(build(0, [[1]], undefined, ['2029-02-01', '2029-03-01'])).toMatchObject({ status: 'incomplete', nextRace: null })
    expect(build(0, [], undefined, [])).toMatchObject({ status: 'empty' })
  })

  it('still shows a race as the next one while it is going on', () => {
    expect(build(0, [[1]], undefined, ['2030-01-01', '2030-01-10']).nextRace?.id).toBe(2)
  })

  it('uses the time zone of the league', () => {
    expect(toLeagueTime(new Date('2027-01-31T18:00:00Z'), 'Europe/Amsterdam')).toBe('2027-01-31 19:00:00')
    expect(toLeagueTime(new Date('2027-07-01T22:30:05Z'), 'Europe/Amsterdam')).toBe('2027-07-02 00:30:05')
  })
})
