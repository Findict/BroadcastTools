import { afterAll, beforeAll, expect, it } from 'vitest'
import type { LeagueData } from '../shared/league'
import { startApi, type Api } from './api'

let api: Api

beforeAll(async () => {
  api = await startApi()
})
afterAll(() => api.stop())

it('has a calendar with the races of one season, and only those', async () => {
  const data: LeagueData = (await api.call('GET', '/api/league')).body
  for (const season of data.seasons) {
    const response = await api.send(`/api/seasons/${season.id}/calendar.ics`)
    expect([response.status, response.headers.get('Content-Type')]).toEqual([200, 'text/calendar; charset=utf-8'])
    const text = await response.text()
    const ids = [...text.matchAll(/UID:race-(\d+)@/g)].map((m) => Number(m[1]))
    expect(ids.sort()).toEqual(data.races.filter((r) => r.seasonId === season.id && r.startTime !== null).map((r) => r.id).sort())
    expect(text).toContain(`X-WR-CALNAME:SSR ${season.title}\r\n`)
  }
  expect((await api.send('/api/seasons/999999/calendar.ics')).status).toBe(404)
})

it('tells calendar apps that it is there, before they get it', async () => {
  for (const path of ['/api/calendar.ics', '/api/seasons/1/calendar.ics']) {
    const response = await api.send(path, { method: 'HEAD' })
    expect([response.status, response.headers.get('Content-Type'), await response.text()]).toEqual([200, 'text/calendar; charset=utf-8', ''])
  }
})
