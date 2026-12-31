import { LEAGUE_TIME_ZONE, type Season } from '../shared/league'
import type { SeasonStatus, SeasonView } from '../shared/standings'
import { toLeagueTime } from '../shared/standings'

const utc = (time: string) => new Date(`${time.replace(' ', 'T')}Z`)

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
  return (time: string) => format.format(utc(time))
}

/** "31 Jan 2027" */
export const formatDate = formatter({ day: 'numeric', month: 'short', year: 'numeric' })

/** "Sunday 31 January" */
export const formatDay = formatter({ weekday: 'long', day: 'numeric', month: 'long' })

const formatMonth = formatter({ month: 'short', year: 'numeric' })

/** The real moment of a time in the time zone of the league. */
export function toMoment(time: string) {
  const guess = utc(time)
  return new Date(guess.getTime() - (utc(toLeagueTime(guess, LEAGUE_TIME_ZONE)).getTime() - guess.getTime()))
}

/** "19:00 CET", and the time where the visitor is when that is different. */
export function formatTime(time: string) {
  const moment = toMoment(time)
  const zone = new Intl.DateTimeFormat('en-GB', { timeZone: LEAGUE_TIME_ZONE, timeZoneName: 'short' }).formatToParts(moment).find((p) => p.type === 'timeZoneName')?.value
  const there = time.slice(11, 16)
  const here = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(moment)
  return here === there ? `${there} ${zone}` : `${there} ${zone} (${here} your time)`
}

/** "In 31 days" */
export function formatCountdown(time: string) {
  const today = toLeagueTime(new Date(), LEAGUE_TIME_ZONE)
  const days = Math.round((utc(`${time.slice(0, 10)} 00:00:00`).getTime() - utc(`${today.slice(0, 10)} 00:00:00`).getTime()) / 86_400_000)
  return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

/** "Sep – Dec 2026" */
export function formatPeriod(view: SeasonView) {
  if (!view.firstDate || !view.lastDate) return 'No dates yet'
  const [first, last] = [formatMonth(view.firstDate), formatMonth(view.lastDate)]
  if (first === last) return first
  return first.slice(-4) === last.slice(-4) ? `${first.slice(0, -5)} – ${last}` : `${first} – ${last}`
}

/** "Season 9" of "Grand Prix Classics Season 9", or the whole title when it has no such thing. */
export const seasonName = (season: Season) => /\bSeason\s+\d+\s*$/i.exec(season.title)?.[0].trim() ?? season.title

export const statusName: Record<SeasonStatus, string> = {
  running: 'Running now',
  upcoming: 'Coming up',
  finished: 'Finished',
  incomplete: 'Not all results are in',
  empty: 'No races yet',
}

export const ordinal = (n: number) => {
  const ending = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${ending}`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
