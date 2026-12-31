import { describe, expect, it } from 'vitest'
import { buildCalendar } from '../shared/calendar'
import { getVideoId } from '../shared/video'

describe('links to videos', () => {
  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?list=abc&v=dQw4w9WgXcQ&t=120s',
    'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'http://m.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ?feature=share',
    'youtube.com/embed/dQw4w9WgXcQ',
  ])('understands %s', (link) => expect(getVideoId(link)).toBe('dQw4w9WgXcQ'))

  it.each(['', 'hello', 'https://www.twitch.tv/videos/123', 'https://youtube.com/@findict52', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'https://youtu.be/short', 'javascript:alert(1)'])('refuses %s', (link) => expect(getVideoId(link)).toBeNull())
})

describe('the calendar', () => {
  const race = { id: 5, seasonId: 1, title: 'São Paulo, night race; long', roundNumber: 3, flagCode: 'br', laps: 50, startTime: '2027-07-04 19:00:00', scoringTableId: null, videoId: null }
  const season = { id: 1, title: 'Season 9', shortName: null, droppedRaces: 0 }
  const text = buildCalendar([race, { ...race, id: 6, startTime: '2027-01-31 19:00:00' }, { ...race, id: 7, startTime: null }], [season], 'https://site.test')

  it('has the right moments, in summer and in winter', () => {
    expect(text.match(/DTSTART:.*/g)).toEqual(['DTSTART:20270704T170000Z', 'DTSTART:20270131T180000Z'])
    expect(text).toContain('DTEND:20270704T190000Z')
  })

  it('links to the race, also in the text', () => {
    const lines = text.replaceAll('\r\n ', '').split('\r\n')
    expect(lines).toContain('DESCRIPTION:Season 9\\, Round 3\\, 50 laps\\nhttps://site.test/races/5')
    expect(lines).toContain('URL:https://site.test/races/5')
  })

  it('follows the rules for calendar files', () => {
    expect(text).toContain('SUMMARY:SSR: São Paulo\\, night race\\; long\r\n')
    expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
    const long = buildCalendar([{ ...race, title: 'é'.repeat(100) }], [season], 'https://site.test')
    expect(Math.max(...long.split('\r\n').map((line) => Buffer.byteLength(line)))).toBeLessThanOrEqual(75)
    expect(long.replaceAll('\r\n ', '')).toContain(`SUMMARY:SSR: ${'é'.repeat(100)}\r\n`)
  })
})
