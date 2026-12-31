import type { Driver } from './league'
import type { Career, League, ScoredResult } from './standings'

export interface RecordRow {
  driver: Driver
  position: number
  value: number
  detail: string | null
}

export interface RecordList {
  key: string
  title: string
  rows: RecordRow[]
  /** How many others have as much as the last one, but don't fit in the list. */
  others: number
}

/** The most wins in a row, counting only the races that the driver took part in. The first time counts. */
export function getBestStreak(results: ScoredResult[]): ScoredResult[] {
  let best: ScoredResult[] = []
  let current: ScoredResult[] = []
  for (const result of results) {
    current = result.position === 1 && !result.isDisqualified ? [...current, result] : []
    if (current.length > best.length) best = current
  }
  return best
}

const share = (n: number, career: Career) => `${Math.round((100 * n) / career.results.length)}% of ${career.results.length} races`

/** The best drivers of all time. */
export function getRecords(league: League, seasonName: (id: number) => string, size = 5): RecordList[] {
  const careers = league.data.drivers.map((d) => league.getCareer(d.id)!).filter((c) => c.results.length > 0)

  function list(key: string, title: string, value: (career: Career) => number, detail: (career: Career) => string | null, lowest = 1): RecordList {
    // With equal numbers, whoever needed fewer races goes first.
    const all = careers
      .map((career) => ({ career, value: value(career) }))
      .filter((r) => r.value >= lowest)
      .sort((a, b) => b.value - a.value || a.career.results.length - b.career.results.length || a.career.driver.name.localeCompare(b.career.driver.name))
    const last = all[size - 1]?.value
    return {
      key,
      title,
      rows: all.slice(0, size).map(({ career, value: own }) => ({ driver: career.driver, position: all.findIndex((r) => r.value === own) + 1, value: own, detail: detail(career) })),
      others: all.slice(size).filter((r) => r.value === last).length,
    }
  }

  const streak = (career: Career) => {
    const [first, ...rest] = getBestStreak(career.results)
    const end = rest.at(-1)!
    const [from, to] = [seasonName(first.race.seasonId), seasonName(end.race.seasonId)]
    return from === to ? `${first.race.title} to ${end.race.title}, ${from}` : `${from} to ${to}`
  }

  return [
    list('titles', 'Championships', (c) => c.titles, (c) => c.seasons.filter((s) => s.isChampion).map((s) => seasonName(s.view.season.id)).reverse().join(', ')),
    list('wins', 'Wins', (c) => c.wins, (c) => share(c.wins, c)),
    list('podiums', 'Podiums', (c) => c.podiums, (c) => share(c.podiums, c)),
    list('fastest', 'Fastest laps', (c) => c.fastestLaps, (c) => share(c.fastestLaps, c)),
    list('streak', 'Wins in a row', (c) => getBestStreak(c.results).length, streak, 2),
    list('races', 'Races', (c) => c.results.length, (c) => {
      const seasons = c.seasons.filter((s) => s.results.length > 0).length
      return `In ${seasons} season${seasons === 1 ? '' : 's'}`
    }),
  ]
}
