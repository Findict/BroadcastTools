import { describe, expect, it } from 'vitest'
import { addPreview, getPreviews } from '../scripts/previews'
import type { LeagueData } from '../shared/league'
import { League } from '../shared/standings'

const article = { seasonId: null, raceId: null, driverId: null, authorDriverId: null, publishedAt: 1 }
const articles = [
  { ...article, id: 4, title: 'A <new> season', intro: 'It starts "soon"', pictureVersion: 'ab12' },
  { ...article, id: 5, title: 'Old news', intro: 'Something', pictureVersion: null },
]

const HTML = '<head>\n    <meta name="description" content="Old" />\n    <title>Old</title>\n  </head>'

const race = { seasonId: 1, flagCode: null, laps: 30, scoringTableId: 1, videoId: null }
const data: LeagueData = {
  seasons: [{ id: 1, title: 'Grand Prix Classics Season 1', shortName: null, droppedRaces: 0 }],
  races: [
    { ...race, id: 1, title: 'First', roundNumber: 1, startTime: '2027-01-31 19:00:00' },
    { ...race, id: 2, title: 'Second', roundNumber: 2, startTime: '2027-07-04 19:00:00' },
  ],
  teams: [{ id: 1, seasonId: 1, name: 'Team', color: null, flagCode: null, logoId: null }],
  drivers: ['Ann', 'Bob', 'New'].map((name, i) => ({ id: i + 1, name, nickname: i === 0 ? 'The $& "Voice"' : null, flagCode: null })),
  entries: [1, 2, 3].map((driverId) => ({ seasonId: 1, driverId, driverNumber: null, teamId: 1 })),
  reports: [],
  finalPositions: [],
  ordersToCheck: [],
  results: [1, 2].map((driverId) => ({ raceId: 1, driverId, position: driverId, status: 'finished' as const, fastestLap: false, teamId: 1 })),
  scoringTables: [{ id: 1, name: 'Points', fastestLapPoints: 0, points: [10, 6] }],
  logos: [],
  site: { discordUrl: '', logoId: null },
}

describe('link previews', () => {
  const previews = new Map(getPreviews(new League(data, '2027-03-01 00:00:00'), articles, 'https://api.test').map((p) => [p.path, p]))

  it('has every page once', () => {
    expect([...previews.keys()]).toEqual(['', 'seasons', 'drivers', 'records', 'articles', 'articles/4', 'articles/5', 'seasons/1', 'races/1', 'races/2', 'drivers/1', 'drivers/2', 'drivers/3'])
  })

  it('tells what is known at that moment', () => {
    expect(previews.get('seasons/1')!.description).toBe('Leader: Ann with 10 points. Leading team: Team. 2 races, Jan – Jul 2027.')
    expect(previews.get('races/1')!.description).toBe('1. Ann, 2. Bob. 31 Jan 2027. Round 1 of 2, 30 laps.')
    expect(previews.get('races/2')!.description).toBe('4 Jul 2027, 19:00 CEST. Round 2 of 2, 30 laps.')
    expect(previews.get('drivers/1')!.description).toBe('Team in Season 1. 1 win, 1 podium, 1 race.')
    expect(previews.get('drivers/3')!.description).toBe('Team in Season 1. Has not raced yet.')
  })

  it('puts it in the page, whatever a name contains', () => {
    const html = addPreview(HTML, previews.get('drivers/1')!, 'https://site.test')
    expect(html).toContain('<meta property="og:title" content="Ann “The $&amp; &quot;Voice&quot;”" />')
    expect(html).toContain('content="https://site.test/drivers/1"')
    expect(html).toContain('content="https://site.test/preview.jpg"')
    expect(html).not.toContain('Old')
  })

  it('shows the picture of an article', () => {
    const html = addPreview(HTML, previews.get('articles/4')!, 'https://site.test')
    expect(html).toContain('<meta property="og:title" content="A &lt;new&gt; season" />')
    expect(html).toContain('<meta property="og:image" content="https://api.test/api/pictures/ab12" />')
    expect(html).not.toContain('og:image:width')
    expect(addPreview(HTML, previews.get('articles/5')!, 'https://site.test')).toContain('content="https://site.test/preview.jpg"')
  })

  it('leaves the picture out when the address of the site is unknown', () => {
    expect(addPreview(HTML, previews.get('')!, undefined)).not.toContain('og:image')
  })
})
