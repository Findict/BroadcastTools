/** The time zone of all start times. */
export const LEAGUE_TIME_ZONE = 'Europe/Amsterdam'

/** Reads a time such as "2027-01-31 19:00:00" as if it is in UTC. */
export const asUtc = (time: string) => new Date(`${time.replace(' ', 'T')}Z`)

/** The date and time in the format of the data, in the time zone of the league. */
export const toLeagueTime = (date: Date, timeZone = LEAGUE_TIME_ZONE) => new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' }).format(date)

/** The real moment of a time in the time zone of the league. */
export function toMoment(time: string) {
  const guess = asUtc(time)
  return new Date(guess.getTime() - (asUtc(toLeagueTime(guess)).getTime() - guess.getTime()))
}
