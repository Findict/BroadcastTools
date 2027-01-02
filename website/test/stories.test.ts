import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { LeagueData, Member } from '../shared/league'
import type { ManagedStory, OwnStory, Story } from '../shared/stories'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'
const SPEEDY = '100000000000000002'
const ROOKIE = '100000000000000003'

let api: Api
let boss: string
let speedy: string
let rookie: string
let ids: Record<string, number>
let raceId: number
let missedRaceId: number
let driverId: number
let otherDriverId: number

const post = (text: unknown, token = speedy, race = raceId) => api.call('PUT', `/api/me/stories/${race}`, { text }, token)
const own = async (token = speedy): Promise<OwnStory[]> => (await api.call('GET', '/api/me/stories', undefined, token)).body
const all = async (): Promise<ManagedStory[]> => (await api.call('GET', '/api/stories', undefined, boss)).body
const visible = async (): Promise<Story[]> => {
  const [race, driver] = [(await api.call('GET', `/api/races/${raceId}/stories`)).body, (await api.call('GET', `/api/drivers/${driverId}/stories`)).body]
  expect(race).toEqual(driver)
  return race
}
const link = (user: string, driver: number | null) => api.call('PUT', `/api/members/${ids[user]}/driver`, { driverId: driver }, boss)
const allow = (user: string, posting: string, ...roles: string[]) => api.call('PUT', `/api/members/${ids[user]}/access`, { posting, roles }, boss)
const todo = async (token: string) => (await api.call('GET', '/api/me', undefined, token)).body.todo
const edit = async (story: OwnStory, body: object) => api.call('PUT', `/api/stories/${story.id}`, { ...story, ...body }, boss)

beforeAll(async () => {
  api = await startApi()
  ;[boss, speedy, rookie] = [await api.signIn(BOSS), await api.signIn(SPEEDY), await api.signIn(ROOKIE)]
  ids = Object.fromEntries((await api.call('GET', '/api/members', undefined, boss)).body.map((m: Member) => [m.username, m.id]))
  const { results, races }: LeagueData = (await api.call('GET', '/api/league')).body
  raceId = races.find((r) => results.some((x) => x.raceId === r.id))!.id
  ;[driverId, otherDriverId] = results.filter((r) => r.raceId === raceId).map((r) => r.driverId)
  missedRaceId = races.find((r) => !results.some((x) => x.raceId === r.id && x.driverId === driverId))!.id
})
afterAll(() => api.stop())

describe('race reports by drivers', () => {
  it('need a confirmed driver who was in the race', async () => {
    expect((await post('Hello')).status).toBe(403)
    await api.call('POST', '/api/me/claim', { driverId }, speedy)
    expect((await post('Hello')).status).toBe(403)
    expect((await link('speedy', driverId)).status).toBe(204)
    expect((await post('Hello', speedy, missedRaceId)).status).toBe(409)
    for (const text of ['', '  ', null, 5, 'x'.repeat(10_001)]) expect((await post(text)).status).toBe(400)
    expect(await all()).toEqual([])
  })

  it('are there for everyone right away, one for each race', async () => {
    expect((await post('My **race**')).status).toBe(204)
    expect(await visible()).toEqual([{ id: expect.any(Number), raceId, driverId, text: 'My **race**', createdAt: expect.any(Number) }])
    expect((await post('Better')).status).toBe(204)
    expect((await visible()).map((s) => s.text)).toEqual(['Better'])
    expect(await own()).toMatchObject([{ raceId, status: 'visible', revision: 2 }])
  })

  it('can only be changed by whoever wrote them', async () => {
    expect((await post('Mine now', rookie)).status).toBe(403)
    expect((await api.call('DELETE', `/api/me/stories/${raceId}`, undefined, rookie)).status).toBe(404)
    const [story] = await all()
    for (const method of ['PUT', 'DELETE']) expect((await api.call(method, `/api/stories/${story.id}`, { ...story, text: 'x' }, rookie)).status).toBe(403)

    // Another account that gets this driver later on.
    await link('speedy', null)
    await link('rookie', driverId)
    expect((await post('Mine now', rookie)).status).toBe(409)
    expect(await own(rookie)).toEqual([])
    await link('rookie', otherDriverId)
    expect((await post('Another view', rookie)).status).toBe(204)
    expect((await api.call('GET', `/api/races/${raceId}/stories`)).body).toHaveLength(2)
    expect((await api.call('DELETE', `/api/me/stories/${raceId}`, undefined, rookie)).status).toBe(204)
    await link('speedy', driverId)
    expect((await visible()).map((s) => s.text)).toEqual(['Better'])
  })

  it('stay hidden when an admin hides them, whatever the driver does', async () => {
    expect((await edit((await all())[0], { status: 'hidden' })).status).toBe(204)
    expect(await visible()).toEqual([])
    expect(await own()).toMatchObject([{ status: 'hidden' }])
    await post('A small change')
    expect(await visible()).toEqual([])
    expect((await edit((await all())[0], { status: 'visible', text: 'By an admin' })).status).toBe(204)
    expect((await visible()).map((s) => s.text)).toEqual(['By an admin'])
  })

  it('wait for approval of exactly this text when a driver needs that', async () => {
    expect((await allow('speedy', 'approval')).status).toBe(204)
    expect((await api.call('GET', '/api/me', undefined, speedy)).body.posting).toBe('approval')
    // What is already there stays, until it is changed.
    expect(await visible()).toHaveLength(1)
    await post('Please approve')
    expect(await visible()).toEqual([])
    const [read] = await all()
    expect(read.status).toBe('waiting')
    await post('Something else')
    expect((await edit(read, { status: 'visible' })).status).toBe(409)
    expect(await visible()).toEqual([])
    expect((await edit((await all())[0], { status: 'visible' })).status).toBe(204)
    expect((await visible()).map((s) => s.text)).toEqual(['Something else'])
  })

  it('can not be posted by someone who is blocked, who can still delete them', async () => {
    await allow('speedy', 'blocked')
    expect((await post('Again')).status).toBe(403)
    expect(await visible()).toHaveLength(1)
    expect((await api.call('DELETE', `/api/me/stories/${raceId}`, undefined, speedy)).status).toBe(204)
    expect(await visible()).toEqual([])
    for (const posting of ['king', null]) expect((await allow('speedy', posting as string)).status).toBe(400)
    await allow('speedy', 'free')
  })

  it('can be approved by an editor, but not their own', async () => {
    await allow('rookie', 'approval', 'editor')
    await allow('speedy', 'approval')
    await post('By speedy')
    await post('By the editor', rookie)
    const [mine, other] = [(await all()).find((s) => s.userId === ids.rookie)!, (await all()).find((s) => s.userId === ids.speedy)!]
    const decide = (story: ManagedStory, isApproved: boolean, token = rookie) => api.call('PUT', `/api/stories/${story.id}/approval`, { isApproved, revision: story.revision }, token)
    expect([await todo(rookie), await todo(boss), await todo(speedy)]).toMatchObject([{ stories: 1 }, { stories: 2 }, { stories: 0 }])

    expect((await decide(other, true, speedy)).status).toBe(403)
    expect((await decide(mine, true)).status).toBe(409)
    expect((await decide({ ...other, revision: other.revision - 1 }, true)).status).toBe(409)
    expect(await visible()).toEqual([])
    expect((await decide(other, true)).status).toBe(204)
    expect((await visible()).map((s) => s.text)).toEqual(['By speedy'])
    expect((await decide(other, false)).status).toBe(409)
    expect((await decide({ ...other, id: 999999 }, true)).status).toBe(404)
    for (const method of ['PUT', 'DELETE']) expect((await api.call(method, `/api/stories/${other.id}`, { ...other, text: 'x' }, rookie)).status).toBe(403)

    expect((await decide(mine, false, boss)).status).toBe(204)
    expect(await own(rookie)).toMatchObject([{ status: 'hidden' }])
    await api.call('DELETE', `/api/me/stories/${raceId}`, undefined, rookie)
  })

  it('leave the site when an editor flags them, until an admin decides', async () => {
    await allow('speedy', 'free')
    const flag = (story: ManagedStory, token = rookie) => api.call('PUT', `/api/stories/${story.id}/flag`, { reason: 'Rude' }, token)
    const [story] = await all()
    expect((await flag(story, speedy)).status).toBe(403)
    expect((await flag(story)).status).toBe(204)
    expect((await flag(story)).status).toBe(409)
    expect((await flag({ ...story, id: 999999 })).status).toBe(404)
    expect(await visible()).toEqual([])
    const [flagged] = await all()
    expect(flagged).toMatchObject({ status: 'waiting', posting: 'approval', flag: { by: 'rookie', reason: 'Rude' } })
    expect([await todo(boss), await todo(rookie)]).toEqual([{ stories: 0, flagged: 1, claims: 0, names: 0, newDrivers: 0, articles: 0, reviews: 0 }, { stories: 0, flagged: 0, claims: 0, names: 0, newDrivers: 0, articles: 0, reviews: 0 }])
    // The driver only sees that it waits.
    expect(JSON.stringify(await own())).not.toContain('Rude')

    // Neither another text nor another choice for the driver gets it past the admins.
    await allow('speedy', 'free')
    await post('Nicer')
    const [again] = await all()
    expect(again).toMatchObject({ status: 'waiting', text: 'Nicer', flag: { reason: 'Rude' } })
    expect((await api.call('PUT', `/api/stories/${again.id}/approval`, { isApproved: true, revision: again.revision }, rookie)).status).toBe(409)
    expect((await api.call('PUT', `/api/stories/${again.id}/approval`, { isApproved: true, revision: again.revision }, boss)).status).toBe(204)
    expect((await all())[0]).toMatchObject({ status: 'visible', flag: null })
  })

  it('never give a banned driver anything back when they are flagged', async () => {
    await allow('speedy', 'blocked')
    const [story] = await all()
    expect((await api.call('PUT', `/api/stories/${story.id}/flag`, {}, rookie)).status).toBe(204)
    expect((await all())[0]).toMatchObject({ posting: 'blocked', flag: { reason: null } })
    expect((await edit((await all())[0], { status: 'hidden' })).status).toBe(204)
    expect((await all())[0]).toMatchObject({ status: 'hidden', flag: null })
    await api.call('DELETE', `/api/me/stories/${raceId}`, undefined, speedy)
    await allow('speedy', 'free')
    await allow('rookie', 'free')
  })

  it('can be deleted by an admin, and go with the race', async () => {
    await post('One')
    const [story] = await all()
    expect((await edit(story, { status: 'king' })).status).toBe(400)
    expect((await api.call('DELETE', `/api/stories/${story.id}`, undefined, boss)).status).toBe(204)
    expect((await api.call('DELETE', `/api/stories/${story.id}`, undefined, boss)).status).toBe(404)
    await post('Two')
    expect((await api.call('DELETE', `/api/races/${raceId}`, undefined, boss)).status).toBe(204)
    expect(await all()).toEqual([])
  })
})
