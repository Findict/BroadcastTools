import { describe, expect, it } from 'vitest'
import type { LeagueData, Result } from '../shared/league'
import { getBestStreak, getRecords } from '../shared/records'
import { League } from '../shared/standings'

/** Each text is one race, with the drivers in the order they finished. A star is the fastest lap. */
function createLeague(...seasons: string[][]) {
  const names = [...new Set(seasons.flat().join('').replaceAll('*', ''))].sort()
  const data: LeagueData = {
    seasons: seasons.map((_, i) => ({ id: i + 1, title: `Season ${i + 1}`, shortName: null, droppedRaces: 0 })),
    races: [],
    teams: [],
    drivers: names.map((name, i) => ({ id: i + 1, name, nickname: null, flagCode: null })),
    entries: seasons.flatMap((_, i) => names.map((_name, d) => ({ seasonId: i + 1, driverId: d + 1, driverNumber: null, teamId: null }))),
    results: [],
    reports: [],
    finalPositions: [],
    ordersToCheck: [],
    scoringTables: [{ id: 1, name: 'Points', fastestLapPoints: 0, points: [10, 6, 4, 3, 2, 1] }],
    logos: [],
    site: { discordUrl: '', logoId: null },
  }
  seasons.forEach((races, s) =>
    races.forEach((order, r) => {
      const id = data.races.length + 1
      data.races.push({ id, seasonId: s + 1, title: `Race ${s + 1}.${r + 1}`, roundNumber: r + 1, flagCode: null, laps: null, startTime: `202${s}-01-0${r + 1} 19:00:00`, scoringTableId: 1, videoId: null })
      let position = 0
      for (const [i, name] of [...order].entries()) {
        if (name === '*') continue
        data.results.push({ raceId: id, driverId: names.indexOf(name) + 1, position: ++position, status: 'finished', fastestLap: order[i + 1] === '*', teamId: null } as Result)
      }
    }),
  )
  return new League(data, '2030-01-01 00:00:00')
}

const read = (league: League, key: string, size?: number) => {
  const { rows, others } = getRecords(league, (id) => `S${id}`, size).find((r) => r.key === key)!
  return { rows: rows.map((r) => `${r.position}. ${r.driver.name} ${r.value}`), details: rows.map((r) => r.detail), others }
}

describe('records', () => {
  it('counts wins, podiums, fastest laps and races over all seasons', () => {
    const league = createLeague(['A*BCD', 'BA*CD'], ['ABD*C'])
    expect(read(league, 'wins').rows).toEqual(['1. A 2', '2. B 1'])
    expect(read(league, 'podiums').rows).toEqual(['1. A 3', '1. B 3', '3. C 2', '4. D 1'])
    expect(read(league, 'fastest').rows).toEqual(['1. A 2', '2. D 1'])
    expect(read(league, 'races').details[0]).toBe('In 2 seasons')
    expect(read(league, 'wins').details[0]).toBe('67% of 3 races')
  })

  it('shares a position when equal, and tells who does not fit', () => {
    const league = createLeague(['ABC', 'BCA', 'CAB'])
    expect(read(league, 'wins', 2)).toMatchObject({ rows: ['1. A 1', '1. B 1'], others: 1 })
    expect(read(league, 'wins')).toMatchObject({ others: 0 })
  })

  it('finds champions of finished seasons only', () => {
    const league = createLeague(['AB', 'AB'], ['BA'])
    league.data.races.push({ ...league.data.races[2], id: 99, roundNumber: 2, title: 'To come', startTime: '2099-01-01 19:00:00' })
    expect(read(new League(league.data, '2030-01-01 00:00:00'), 'titles')).toMatchObject({ rows: ['1. A 1'], details: ['S1'] })
  })

  it('finds the longest row of wins, also from one season to the next', () => {
    const league = createLeague(['AB', 'BA', 'AB'], ['AB', 'B', 'AB', 'BA'])
    expect(getBestStreak(league.getCareer(1)!.results).map((r) => r.race.title)).toEqual(['Race 1.3', 'Race 2.1', 'Race 2.3'])
    // One win isn't a row.
    expect(read(league, 'streak')).toMatchObject({ rows: ['1. A 3'], details: ['S1 to S2'] })
    expect(read(createLeague(['AB', 'AB', 'BA']), 'streak').details).toEqual(['Race 1.1 to Race 1.2, S1'])
  })
})
