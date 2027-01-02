import { asUtc, toLeagueTime, toMoment } from './time'
import type { TodoKind } from './todo'

/** When an editor or admin gets a private message about what is waiting for them. */
export interface Reminder {
  isOn: boolean
  /** 0 is Sunday. */
  days: number[]
  /** "18:30", in their own time zone. */
  time: string
  timeZone: string
  kinds: TodoKind[]
  /** Discord refused the last message. */
  isBlocked: boolean
}

const DAY = 86_400_000

/** The first moment after this one, whatever the clock does in the meantime. There has to be at least one day. */
export function getNextMoment({ days, time, timeZone }: Pick<Reminder, 'days' | 'time' | 'timeZone'>, after: Date): Date {
  const today = asUtc(`${toLeagueTime(after, timeZone).slice(0, 10)} 00:00:00`).getTime()
  for (let i = 0; ; i++) {
    const day = new Date(today + i * DAY)
    const moment = toMoment(`${day.toISOString().slice(0, 10)} ${time}:00`, timeZone)
    if (days.includes(day.getUTCDay()) && moment > after) return moment
    if (i > 14) throw new Error('No days')
  }
}
