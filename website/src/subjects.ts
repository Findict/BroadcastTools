import type { Subject, SubjectType } from '../shared/articles'
import type { League } from '../shared/standings'
import { formatDate, seasonName } from './format'

export const subjectNames: Record<SubjectType, string> = { race: 'Races', driver: 'Drivers', season: 'Seasons', report: 'Steward reports' }

/** How to show something that an article is about. */
export interface SubjectView extends Subject {
  key: string
  name: string
  sub: string
  flagCode?: string | null
  to: string
}

/** Nothing when it is no longer there, or when it is a steward report that isn't published. */
export function describeSubject(league: League, { type, id }: Subject): SubjectView | undefined {
  const shared = { type, id, key: `${type}-${id}` }
  if (type === 'season') {
    const season = league.getSeason(id)?.season
    return season && { ...shared, name: seasonName(season), sub: 'Season', to: `/seasons/${id}` }
  }
  if (type === 'driver') {
    const driver = league.drivers.get(id)
    return driver && { ...shared, name: driver.name, sub: driver.nickname ? `“${driver.nickname}”` : 'Driver', flagCode: driver.flagCode, to: `/drivers/${id}` }
  }
  const report = type === 'report' ? league.data.reports.find((r) => r.id === id && !r.isDraft) : undefined
  const race = league.races.get(type === 'report' ? (report?.raceId ?? 0) : id)
  if (!race) return undefined
  const season = seasonName(league.getSeason(race.seasonId)!.season)
  if (report) {
    return { ...shared, name: report.drivers.map((d) => league.drivers.get(d.driverId)?.name).join(', '), sub: `Steward report · ${race.title}, ${season}`, flagCode: race.flagCode, to: `/races/${race.id}#report-${id}` }
  }
  return { ...shared, name: race.title, sub: [season, race.startTime && formatDate(race.startTime)].filter(Boolean).join(' · '), flagCode: race.flagCode, to: `/races/${id}` }
}

/** Everything there is to choose, what was latest first. */
export function getSubjects(league: League): Record<SubjectType, SubjectView[]> {
  const describe = (type: SubjectType, items: { id: number }[]) => items.map(({ id }) => describeSubject(league, { type, id })).filter((s) => s !== undefined)
  return {
    race: describe('race', league.seasons.flatMap((s) => s.races)),
    driver: describe('driver', league.data.drivers).sort((a, b) => a.name.localeCompare(b.name)),
    season: describe('season', league.seasons.map((s) => s.season)),
    report: describe('report', league.data.reports.toSorted((a, b) => b.id - a.id)),
  }
}
