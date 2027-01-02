import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { BOT_TOKEN } from '../scripts/fake-discord.mjs'
import type { LeagueData, Member } from '../shared/league'
import { getNextMoment, type Reminder } from '../shared/reminders'
import { toMoment } from '../shared/time'
import { startApi, type Api } from './api'

const ALL = [0, 1, 2, 3, 4, 5, 6]

describe('the next reminder', () => {
  const next = (days: number[], time: string, timeZone: string, after: string) => getNextMoment({ days, time, timeZone }, new Date(after)).toISOString().slice(0, 16)

  it('is at that time on the clock of the user', () => {
    expect(next(ALL, '18:00', 'Europe/Amsterdam', '2027-01-02T12:00Z')).toBe('2027-01-02T17:00')
    expect(next(ALL, '18:00', 'Europe/Amsterdam', '2027-01-02T17:00Z')).toBe('2027-01-03T17:00')
    expect(next(ALL, '18:00', 'America/New_York', '2027-01-02T12:00Z')).toBe('2027-01-02T23:00')
    // It is already Sunday there.
    expect(next([0], '08:00', 'Pacific/Auckland', '2027-01-02T12:00Z')).toBe('2027-01-02T19:00')
  })

  it('is only on the chosen days', () => {
    // A Saturday.
    expect(next([1, 4], '09:30', 'UTC', '2027-01-02T12:00Z')).toBe('2027-01-04T09:30')
    expect(next([1, 4], '09:30', 'UTC', '2027-01-04T09:30Z')).toBe('2027-01-07T09:30')
    expect(next([6], '09:30', 'UTC', '2027-01-02T12:00Z')).toBe('2027-01-09T09:30')
  })

  it('stays at the same time when the clock changes', () => {
    expect(next(ALL, '08:00', 'Europe/Amsterdam', '2027-03-27T12:00Z')).toBe('2027-03-28T06:00')
    expect(next(ALL, '08:00', 'Europe/Amsterdam', '2027-10-30T12:00Z')).toBe('2027-10-31T07:00')
    // Right before and after the change itself.
    expect(toMoment('2027-03-28 01:30:00').toISOString()).toBe('2027-03-28T00:30:00.000Z')
    expect(toMoment('2027-03-28 03:30:00').toISOString()).toBe('2027-03-28T01:30:00.000Z')
    expect(toMoment('2027-10-31 03:30:00').toISOString()).toBe('2027-10-31T02:30:00.000Z')
    // Also when that time doesn't exist, or exists twice, it is once a day.
    for (const [start, end] of [['2027-03-27', '2027-03-29'], ['2027-10-30', '2027-11-01']]) {
      let moment = new Date(`${start}T00:00Z`)
      let count = 0
      while ((moment = getNextMoment({ days: ALL, time: '02:30', timeZone: 'Europe/Amsterdam' }, moment)) < new Date(`${end}T12:00Z`)) count++
      expect(count).toBe(3)
    }
  })
})

describe('a reminder', () => {
  const [BOSS, SPEEDY, ROOKIE] = ['100000000000000001', '100000000000000002', '100000000000000003']
  let api: Api
  let boss: string
  let speedy: string
  let rookie: string
  let ids: Record<string, number>
  let data: LeagueData

  const get = async (token: string): Promise<Reminder | null> => (await api.call('GET', '/api/me', undefined, token)).body.reminder
  const set = async (token: string, body: object = {}) => (await api.call('PUT', '/api/me/reminder', { ...(await get(token)), isOn: true, ...body }, token)).status
  const run = (sql: string, ...values: unknown[]) => api.env.DB.prepare(sql).bind(...values).run()
  const nextAt = (user: string) => api.env.DB.prepare('SELECT next_at FROM reminders WHERE user_id = ?').bind(ids[user]).first<number | null>('next_at')
  /** As if the time has come. */
  const due = async () => {
    await run('UPDATE reminders SET next_at = 1000 WHERE next_at IS NOT NULL')
    await api.runSchedule()
    return api.messages.splice(0).map((m) => [m.to, m.embeds[0].description])
  }
  const submitArticle = async () => {
    const { id } = (await api.call('POST', '/api/me/articles', { title: 'x' }, speedy)).body
    await api.call('PUT', `/api/me/articles/${id}`, { title: 'x', text: 'x', about: [], credits: [], pictureVersion: null, revision: 1, isReady: true }, speedy)
  }

  beforeAll(async () => {
    api = await startApi()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    ;[boss, speedy, rookie] = [await api.signIn(BOSS), await api.signIn(SPEEDY), await api.signIn(ROOKIE)]
    ids = Object.fromEntries((await api.call('GET', '/api/members', undefined, boss)).body.map((m: Member) => [m.username, m.id]))
    data = (await api.call('GET', '/api/league')).body
  })
  beforeEach(async () => {
    api.env.DISCORD_BOT_TOKEN = BOT_TOKEN
    api.messages.length = 0
    for (const table of ['reminders', 'articles', 'claims', 'user_roles', 'notifications']) await run(`DELETE FROM ${table}`)
    await run("INSERT INTO claims (user_id, driver_id, status, created_at) VALUES (?, ?, 'confirmed', 0)", ids.speedy, data.drivers[0].id)
  })
  afterAll(() => api.stop())

  it('is for editors and admins, each about what is up to them', async () => {
    expect(await get(speedy)).toBeNull()
    expect((await api.call('PUT', '/api/me/reminder', {}, speedy)).status).toBe(403)
    await run("INSERT INTO user_roles (user_id, role) VALUES (?, 'editor')", ids.speedy)
    expect(await get(speedy)).toMatchObject({ isOn: false, days: ALL, kinds: ['reviews', 'articles', 'stories'] })
    expect(await set(speedy, { kinds: ['claims'] })).toBe(400)
    // Also for an admin without a driver profile.
    expect((await get(boss))!.kinds).toEqual(['reviews', 'articles', 'flagged', 'stories', 'claims', 'newDrivers', 'names'])
    api.env.DISCORD_BOT_TOKEN = undefined
    expect(await get(boss)).toBeNull()
  })

  it('remembers every choice, and refuses what makes no sense', async () => {
    for (const body of [{ days: [] }, { days: [7] }, { days: ['1'] }, { kinds: [] }, { kinds: ['x'] }, { time: '24:00' }, { time: null }, { timeZone: 'Mars/Base' }]) expect(await set(boss, body)).toBe(400)
    expect(await nextAt('boss')).toBeNull()
    const choice = { days: [1, 4], time: '07:30', timeZone: 'America/New_York', kinds: ['articles', 'claims'] }
    expect(await set(boss, choice)).toBe(204)
    expect(await get(boss)).toEqual({ isOn: true, isBlocked: false, ...choice })
    expect(await nextAt('boss')).toBeGreaterThan(Date.now() / 1000)
    expect(await set(boss, { isOn: false })).toBe(204)
    expect(await get(boss)).toEqual({ isOn: false, isBlocked: false, ...choice })
    expect(await due()).toEqual([])
  })

  it('has everything that is waiting, once each time', async () => {
    await set(boss)
    expect(await due()).toEqual([])
    await submitArticle()
    await submitArticle()
    await run("INSERT INTO claims (user_id, driver_id, status, created_at) VALUES (?, ?, 'provisional', 0)", ids.rookie, data.drivers[1].id)
    // Not before its time.
    await api.runSchedule()
    expect(api.messages).toEqual([])
    expect(await due()).toEqual([['boss', '- 2 articles by drivers to review\n- 1 driver profile to confirm']])
    expect(await nextAt('boss')).toBeGreaterThan(Date.now() / 1000)
    await api.runSchedule()
    expect(api.messages).toEqual([])

    await set(boss, { kinds: ['claims'] })
    expect(await due()).toEqual([['boss', '- 1 driver profile to confirm']])
  })

  it('stops when someone is no editor any more', async () => {
    await run("INSERT INTO user_roles (user_id, role) VALUES (?, 'editor')", ids.speedy)
    await set(speedy)
    await run("INSERT INTO articles (id, title, author_id, created_at) VALUES (9000, 'x', NULL, 0)")
    await run("INSERT INTO article_reviews (article_id, status, changed_at) VALUES (9000, 'submitted', 0)")
    expect(await due()).toEqual([['speedy', '- 1 article by drivers to review']])
    await run('DELETE FROM user_roles')
    expect(await due()).toEqual([])
  })

  it('tries again when Discord has a problem, but not when someone refuses messages', async () => {
    await submitArticle()
    await set(boss)
    api.env.DISCORD_BOT_TOKEN = 'wrong'
    expect(await due()).toEqual([])
    const soon = (await nextAt('boss'))! - Date.now() / 1000
    expect(soon).toBeGreaterThan(0)
    expect(soon).toBeLessThanOrEqual(900)
    api.env.DISCORD_BOT_TOKEN = BOT_TOKEN
    expect(await due()).toHaveLength(1)

    await set(boss, { isOn: false })
    await run("INSERT INTO user_roles (user_id, role) VALUES (?, 'editor')", ids.rookie)
    await set(rookie, { days: [(new Date().getUTCDay() + 3) % 7] })
    expect(await due()).toEqual([])
    expect((await nextAt('rookie'))! - Date.now() / 1000).toBeGreaterThan(86_400)
    expect((await get(rookie))!.isBlocked).toBe(true)
  })

  it('can be tried right away', async () => {
    const test = async () => (await api.call('POST', '/api/me/reminder/test', undefined, boss)).status
    expect(await test()).toBe(429)
    await set(boss)
    expect(await test()).toBe(204)
    expect(api.messages).toMatchObject([{ to: 'boss', embeds: [{ title: 'This works!' }] }])
    expect(await test()).toBe(429)
    await submitArticle()
    await run('UPDATE reminders SET tested_at = 0')
    expect(await test()).toBe(204)
    expect(api.messages[1]).toMatchObject({ embeds: [{ title: 'This is waiting for you', url: 'https://site.test/league/manage', description: '- 1 article by drivers to review' }] })
  })

  it('leaves the other messages for the next time', async () => {
    await run('UPDATE reminders SET next_at = NULL')
    await api.call('PUT', '/api/discord/servers/200000000000000001', { channels: { article: '300000000000000003' } }, boss)
    const { id } = (await api.call('POST', '/api/articles', { title: 'News' }, boss)).body
    await api.call('PUT', `/api/articles/${id}`, { title: 'News', text: 'x', about: [], revision: 1, isPublished: true }, boss)
    await run('UPDATE messages SET created_at = 1000')
    await submitArticle()
    await set(boss)
    await run('UPDATE reminders SET next_at = 1000')
    await api.runSchedule()
    expect(api.messages.map((m) => m.embeds[0].title)).toEqual(['This is waiting for you'])
    await api.runSchedule()
    expect(api.messages.map((m) => m.embeds[0].title)).toEqual(['This is waiting for you', 'News'])
  })
})
