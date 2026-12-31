import type { Race, Season } from './league'
import { toMoment } from './time'

/** How long a race evening takes in the calendar, as the data only has the start. */
const HOURS = 2

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '')

/** Lines can't be longer than 75 bytes. The rest goes on the next line, after a space. */
function fold(line: string) {
  const parts: string[] = []
  let part = ''
  let size = 0
  for (const character of line) {
    const length = new TextEncoder().encode(character).length
    if (size + length > 74) {
      parts.push(part)
      part = ''
      size = 0
    }
    part += character
    size += length
  }
  return [...parts, part].join('\r\n ')
}

/**
 * The races with a date, as a calendar file that every calendar app can read.
 * @param name What such an app calls it.
 */
export function buildCalendar(races: Race[], seasons: Season[], siteUrl: string, name = 'SSR Grand Prix Classics', now = new Date()) {
  const titles = new Map(seasons.map((s) => [s.id, s.title]))
  const events = races.flatMap((race) => {
    if (race.startTime === null) return []
    const start = toMoment(race.startTime)
    const url = `${siteUrl}/races/${race.id}`
    const details = [titles.get(race.seasonId), race.roundNumber === null ? null : `Round ${race.roundNumber}`, race.laps === null ? null : `${race.laps} laps`]
    return [
      'BEGIN:VEVENT',
      `UID:race-${race.id}@${new URL(siteUrl).hostname}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(new Date(start.getTime() + HOURS * 3_600_000))}`,
      `SUMMARY:${escape(`SSR: ${race.title}`)}`,
      // Not every calendar app shows the URL of an event, so it is in the text too.
      `DESCRIPTION:${escape(`${details.filter(Boolean).join(', ')}\n${url}`)}`,
      `URL:${url}`,
      'END:VEVENT',
    ]
  })

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SSR Grand Prix Classics//Website//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escape(name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    'X-PUBLISHED-TTL:PT12H',
    ...events,
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n')
}
