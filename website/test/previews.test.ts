import { loadImage } from '@napi-rs/canvas'
import { describe, expect, it, vi } from 'vitest'
import { createPainter, drawMarkers } from '../scripts/pictures'
import { addPreview, getPreviews, getSlotPreviews } from '../scripts/previews'
import type { LeagueData } from '../shared/league'
import { League } from '../shared/standings'

const article = { about: [], authorDriverId: null, publishedAt: 1 }
const articles = [
  { ...article, id: 4, title: 'A <new> season', intro: 'It starts "soon"', pictureVersion: 'ab12' },
  { ...article, id: 5, title: 'Old news', intro: 'Something', pictureVersion: null, authorDriverId: 2 },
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
  reports: [
    { id: 7, raceId: 1, isDraft: false, drivers: [{ driverId: 2, penalty: null }, { driverId: 1, penalty: '5 seconds' }] },
    { id: 8, raceId: 1, isDraft: true, drivers: [{ driverId: 3, penalty: null }] },
    { id: 9, raceId: 1, isDraft: false, drivers: [1, 2, 3, 1, 2].map((driverId) => ({ driverId, penalty: null })) },
  ],
  finalPositions: [],
  ordersToCheck: [],
  results: [1, 2].map((driverId) => ({ raceId: 1, driverId, position: driverId, status: 'finished' as const, fastestLap: false, teamId: 1 })),
  scoringTables: [{ id: 1, name: 'Points', fastestLapPoints: 0, points: [10, 6] }],
  logos: [],
  site: { discordUrl: '', logoId: null },
}

describe('link previews', () => {
  const league = new League(data, '2027-03-01 00:00:00')
  const previews = new Map(getPreviews(league, articles).map((p) => [p.path, p]))

  it('has every page once', () => {
    expect([...previews.keys()]).toEqual(['', 'seasons', 'drivers', 'records', 'articles', 'articles/4', 'articles/5', 'seasons/1', 'races/1', 'races/2', 'reports/7', 'reports/9', 'drivers/1', 'drivers/2', 'drivers/3'])
  })

  it('tells what is known at that moment', () => {
    expect(previews.get('seasons/1')!.description).toBe('Leader: Ann with 10 points. Leading team: Team. 2 races, Jan – Jul 2027.')
    expect(previews.get('races/1')!.description).toBe('1. Ann, 2. Bob. 31 Jan 2027. Round 1 of 2, 30 laps.')
    expect(previews.get('races/2')!.description).toBe('4 Jul 2027, 19:00 CEST. Round 2 of 2, 30 laps.')
    expect(previews.get('reports/7')).toMatchObject({ title: 'Steward report: First, Season 1', description: 'Bob: no penalty. Ann: 5 seconds.' })
    expect(previews.get('drivers/1')!.description).toBe('Team in Season 1. 1 win, 1 podium, 1 race.')
    expect(previews.get('drivers/3')!.description).toBe('Team in Season 1. Has not raced yet.')
  })

  it('names the author of an article, or else shows how it starts', () => {
    expect(previews.get('articles/4')!.description).toBe('It starts "soon"')
    expect(previews.get('articles/5')!.description).toBe('By Bob')
  })

  it('prepares pages for what is published next, but not for what already is', () => {
    const slots = getSlotPreviews({ articles: [3, 5, 6], reports: [8, 9, 10] }, [...previews.values()], 'https://api.test')
    expect(slots.map((p) => p.path)).toEqual(['articles/3', 'articles/6', 'reports/8', 'reports/10'])

    const html = addPreview(HTML, slots[1], 'https://site.test', slots[1].picture)
    expect(html).toContain('<meta property="og:title" content="SSR Grand Prix Classics" />')
    expect(html).toContain('<meta property="og:description" content="A new article has been published. Go and read about it now!" />')
    expect(html).toContain('<meta property="og:url" content="https://site.test/articles/6" />')
    expect(html).toContain('<meta property="og:image" content="https://api.test/api/previews/articles/6" />')
    expect(html).not.toContain('og:site_name')
    expect(slots[2].description).toBe('A new steward report has been published. Go and read about it now!')
  })

  it('puts it in the page, whatever a name contains', () => {
    const html = addPreview(HTML, previews.get('drivers/1')!, 'https://site.test', 'previews/drivers/1.jpg?v=ab')
    expect(html).toContain('<meta property="og:title" content="Ann “The $&amp; &quot;Voice&quot;”" />')
    expect(html).toContain('content="https://site.test/drivers/1"')
    expect(html).toContain('content="https://site.test/previews/drivers/1.jpg?v=ab"')
    expect(html).not.toContain('Old')
  })

  it('draws a picture for everything, also when a file is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const asked: string[] = []
    const draw = createPainter(league, async (path) => {
      asked.push(path)
      throw new Error('status 404')
    })
    for (const subject of [{ type: 'site' as const }, ...[...previews.values()].flatMap((p) => p.subject ?? [])]) {
      const image = await loadImage(await draw(subject))
      expect([image.width, image.height]).toEqual([1200, 630])
    }
    expect(asked).toEqual(['/api/pictures/ab12'])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('draws the stars of the American flag', () => {
    const svg = drawMarkers('<svg><marker id="a" markerWidth="30"><path d="M1 1"/></marker><path fill="none" marker-mid="url(#a)" d="m0 0 16 11h61 61L47 37h61 5z"/></svg>')
    expect(svg.match(/translate\([^)]*\)/g)).toEqual(['translate(16 11)', 'translate(77 11)', 'translate(138 11)', 'translate(47 37)', 'translate(108 37)'])
    expect(svg).not.toContain('marker')
  })

  it('leaves the picture out when the address of the site is unknown', () => {
    expect(addPreview(HTML, previews.get('')!, undefined)).not.toContain('og:image')
  })
})
