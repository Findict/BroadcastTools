import { byPosition } from './finalOrder'
import type { Driver, Entry, LeagueData, Logo, Race, ReportSummary, Result, ScoringTable, Season, Team } from './league'
import { asUtc } from './time'

/*
 * Turns the plain data into standings and careers.
 * The rules are the same as in the broadcasting app (SeriesProcessor.cs), so both always show the same numbers.
 */

/** With the position that counts. That is the one of the stewards, if they changed the order of the race. */
export interface ScoredResult extends Result {
  trackPosition: number
  isDisqualified: boolean
  points: number
  race: Race
  /** Whether the stewards are still looking at this driver. */
  isInvestigated: boolean
  penalties: { reportId: number; text: string }[]
}

export interface DriverStanding {
  driver: Driver
  entry: Entry
  team: Team | null
  position: number
  points: number
  /** What the results that don't count would have been worth. */
  droppedPoints: number
  /** The races that are left out of the points. */
  droppedRaceIds: Set<number>
  results: ScoredResult[]
}

export interface TeamStanding {
  team: Team
  position: number
  points: number
  drivers: Driver[]
}

export type SeasonStatus = 'running' | 'upcoming' | 'finished' | 'incomplete' | 'empty'

export interface SeasonView {
  season: Season
  races: Race[]
  drivers: DriverStanding[]
  teams: TeamStanding[]
  status: SeasonStatus
  racesDone: number
  nextRace: Race | null
  firstDate: string | null
  lastDate: string | null
}

export interface CareerSeason {
  view: SeasonView
  standing: DriverStanding | null
  results: ScoredResult[]
  isChampion: boolean
}

export interface Career {
  driver: Driver
  /** The oldest first. */
  results: ScoredResult[]
  /** The latest first. */
  seasons: CareerSeason[]
  titles: number
  wins: number
  podiums: number
  fastestLaps: number
  retirements: number
  points: number
  averageFinish: number | null
  bestResult: ScoredResult | null
  debut: ScoredResult | null
  bestSeason: CareerSeason | null
}

const byRound = (a: Race, b: Race) => (a.roundNumber ?? 0) - (b.roundNumber ?? 0) || compareText(a.startTime, b.startTime)

const compareText = (a: string | null, b: string | null) => ((a ?? '') < (b ?? '') ? -1 : (a ?? '') > (b ?? '') ? 1 : 0)

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0)

function groupBy<T, K>(items: T[], key: (item: T) => K) {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const group = groups.get(key(item))
    if (group) group.push(item)
    else groups.set(key(item), [item])
  }
  return groups
}

/** With equal points the one with more wins is ahead, then more second places, and so on. */
function compareRecords(all: ScoredResult[], others: ScoredResult[]) {
  const [a, b] = [all, others].map((results) => results.filter((r) => !r.isDisqualified))
  const last = Math.max(0, ...a.map((r) => r.position), ...b.map((r) => r.position))
  for (let position = 1; position <= last; position++) {
    const difference = b.filter((r) => r.position === position).length - a.filter((r) => r.position === position).length
    if (difference !== 0) return difference
  }
  return 0
}

/** Equal points and equal results share a position. */
function rank<T extends { points: number; position: number }>(items: T[], getResults: (item: T) => ScoredResult[]): T[] {
  const compare = (a: T, b: T) => b.points - a.points || compareRecords(getResults(a), getResults(b))
  items.sort(compare)
  items.forEach((item, index) => {
    item.position = index > 0 && compare(items[index - 1], item) === 0 ? items[index - 1].position : index + 1
  })
  return items
}

/** Moves a time such as "2027-01-31 19:00:00" by a number of hours. */
function addHours(time: string, hours: number) {
  return new Date(asUtc(time).getTime() + hours * 3_600_000).toISOString().slice(0, 19).replace('T', ' ')
}

export class League {
  readonly drivers: Map<number, Driver>
  readonly teams: Map<number, Team>
  readonly races: Map<number, Race>
  readonly logos: Map<number, Logo>
  readonly scoringTables: Map<number, ScoringTable>
  /** The running season first, then the latest. */
  readonly seasons: SeasonView[]

  private readonly reportsByRace: Map<number, ReportSummary[]>
  private readonly resultsByRace: Map<number, ScoredResult[]>
  private readonly resultsByDriver: Map<number, ScoredResult[]>
  private readonly careers = new Map<number, Career>()

  /** @param now The current time in the time zone of the league, see toLeagueTime. */
  constructor(readonly data: LeagueData, private readonly now: string) {
    const byId = <T extends { id: number }>(items: T[]) => new Map(items.map((item) => [item.id, item]))
    this.drivers = byId(data.drivers)
    this.teams = byId(data.teams)
    this.races = byId(data.races)
    this.logos = byId(data.logos)
    this.scoringTables = byId(data.scoringTables)

    this.reportsByRace = groupBy(data.reports, (r) => r.raceId)

    const finalPositions = new Map(data.finalPositions.map((f) => [`${f.raceId}-${f.driverId}`, f]))
    const results = data.results.map((track): ScoredResult => {
      const final = finalPositions.get(`${track.raceId}-${track.driverId}`)
      const r = { ...track, position: final?.position ?? track.position, isDisqualified: final?.isDisqualified ?? false }
      const race = this.races.get(r.raceId)!
      const own = this.getReports(r.raceId).flatMap(({ id, isDraft, drivers }) => drivers.filter((d) => d.driverId === r.driverId).map(({ penalty }) => ({ id, isDraft, penalty })))
      return {
        ...r,
        trackPosition: track.position,
        race,
        points: r.isDisqualified ? 0 : this.getPoints(r, race),
        isInvestigated: own.some((report) => report.isDraft),
        penalties: own.flatMap(({ id, penalty }) => (penalty === null ? [] : { reportId: id, text: penalty })),
      }
    })
    this.resultsByRace = groupBy([...results].sort(byPosition), (r) => r.raceId)
    this.resultsByDriver = groupBy(
      [...results].sort((a, b) => compareText(a.race.startTime, b.race.startTime) || a.raceId - b.raceId),
      (r) => r.driverId,
    )

    const isRunning = (view: SeasonView) => Number(view.status === 'running')
    this.seasons = data.seasons
      .map((season) => this.buildSeason(season))
      .sort((a, b) => isRunning(b) - isRunning(a) || compareText(b.firstDate, a.firstDate) || b.season.id - a.season.id)
  }

  getSeason = (id: number) => this.seasons.find((s) => s.season.id === id)

  /** In finishing order. */
  getResults = (raceId: number) => this.resultsByRace.get(raceId) ?? []

  /** Of the stewards. The drafts too, as far as everyone may know them. */
  getReports = (raceId: number) => this.reportsByRace.get(raceId) ?? []

  getCareer(driverId: number): Career | undefined {
    const driver = this.drivers.get(driverId)
    if (!driver) return undefined

    let career = this.careers.get(driverId)
    if (!career) this.careers.set(driverId, (career = this.buildCareer(driver)))
    return career
  }

  private getPoints(result: Result, race: Race) {
    const table = race.scoringTableId === null ? undefined : this.scoringTables.get(race.scoringTableId)
    return (table?.points[result.position - 1] ?? 0) + (result.fastestLap ? (table?.fastestLapPoints ?? 0) : 0)
  }

  private buildSeason(season: Season): SeasonView {
    const races = this.data.races.filter((r) => r.seasonId === season.id).sort(byRound)
    const entries = this.data.entries.filter((e) => e.seasonId === season.id)
    const entered = new Set(entries.map((e) => e.driverId))
    const results = races.flatMap((r) => this.getResults(r.id)).filter((r) => entered.has(r.driverId))
    const resultsByDriver = groupBy(results, (r) => r.driverId)
    const resultsByTeam = groupBy(results, (r) => r.teamId)
    const racesDone = new Set(results.map((r) => r.raceId)).size

    const drivers = entries.map((entry): DriverStanding => {
      const own = resultsByDriver.get(entry.driverId) ?? []
      // The best first. Of equal points the worst position is the one to drop.
      const ranked = [...own].sort((a, b) => b.points - a.points || a.position - b.position)
      const points = ranked.map((r) => r.points)
      const counted = Math.max(races.length - season.droppedRaces, 0)
      // A race that they missed is already one that doesn't count.
      const dropped = Math.max(own.length - racesDone + season.droppedRaces, 0)
      return {
        driver: this.drivers.get(entry.driverId)!,
        entry,
        team: entry.teamId === null ? null : (this.teams.get(entry.teamId) ?? null),
        position: 0,
        points: sum(points.slice(0, counted)),
        droppedPoints: dropped === 0 ? 0 : sum(points.slice(-dropped)),
        droppedRaceIds: new Set(ranked.slice(counted).map((r) => r.raceId)),
        results: own,
      }
    })

    const teams = this.data.teams
      .filter((t) => t.seasonId === season.id)
      .map((team): TeamStanding => ({
        team,
        position: 0,
        points: sum((resultsByTeam.get(team.id) ?? []).map((r) => r.points)),
        drivers: entries.filter((e) => e.teamId === team.id).map((e) => this.drivers.get(e.driverId)!),
      }))

    const dates = races.flatMap((r) => r.startTime ?? []).sort()
    const [firstDate, lastDate] = [dates.at(0) ?? null, dates.at(-1) ?? null]

    return {
      season,
      races,
      drivers: rank(drivers, (d) => d.results),
      teams: rank(teams, (t) => resultsByTeam.get(t.team.id) ?? []),
      racesDone,
      status: this.getStatus(races.length, racesDone, firstDate, lastDate),
      nextRace: races.find((r) => this.getResults(r.id).length === 0 && r.startTime !== null && r.startTime >= addHours(this.now, -12)) ?? null,
      firstDate,
      lastDate,
    }
  }

  private getStatus(races: number, racesDone: number, firstDate: string | null, lastDate: string | null): SeasonStatus {
    if (races === 0) return 'empty'
    if (racesDone >= races) return 'finished'
    if (firstDate !== null && (firstDate <= this.now || racesDone > 0) && lastDate! > addHours(this.now, -24)) return 'running'
    return racesDone > 0 || (lastDate !== null && lastDate < this.now) ? 'incomplete' : 'upcoming'
  }

  private buildCareer(driver: Driver): Career {
    const results = this.resultsByDriver.get(driver.id) ?? []
    const classified = results.filter((r) => !r.isDisqualified)
    const finishes = classified.filter((r) => r.status !== 'dnf')

    const seasons = this.seasons
      .map((view): CareerSeason => {
        const standing = view.drivers.find((d) => d.driver.id === driver.id) ?? null
        return {
          view,
          standing,
          results: results.filter((r) => r.race.seasonId === view.season.id),
          isChampion: view.status === 'finished' && standing?.position === 1 && standing.results.length > 0,
        }
      })
      .filter((s) => s.standing !== null || s.results.length > 0)
      .sort((a, b) => compareText(b.view.lastDate ?? '9', a.view.lastDate ?? '9'))

    const lowest = <T>(items: T[], value: (item: T) => number) => items.reduce<T | null>((best, item) => (best === null || value(item) < value(best) ? item : best), null)

    return {
      driver,
      results,
      seasons,
      titles: seasons.filter((s) => s.isChampion).length,
      wins: classified.filter((r) => r.position === 1).length,
      podiums: classified.filter((r) => r.position <= 3).length,
      fastestLaps: results.filter((r) => r.fastestLap).length,
      retirements: results.filter((r) => r.status === 'dnf').length,
      points: sum(results.map((r) => r.points)),
      averageFinish: finishes.length === 0 ? null : sum(finishes.map((r) => r.position)) / finishes.length,
      bestResult: lowest(finishes, (r) => r.position),
      debut: results[0] ?? null,
      bestSeason: lowest(
        seasons.filter((s) => s.view.status === 'finished' && s.standing !== null && s.standing.results.length > 0),
        (s) => s.standing!.position,
      ),
    }
  }
}
