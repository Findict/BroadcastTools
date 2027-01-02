import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Article, ArticleSummary } from '../shared/articles'
import type { LeagueData, Me, Member } from '../shared/league'
import type { Review, ReviewSummary } from '../shared/reviews'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'
const SPEEDY = '100000000000000002'
const ROOKIE = '100000000000000003'
const NEWS = '300000000000000003'
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))

/** The admin has no driver profile. The driver and the editor do. */
let api: Api
let boss: string
let driver: string
let editor: string
let ids: Record<string, number>
let data: LeagueData
let driverId: number
let editorDriverId: number

const own = (token = driver) => ({
  path: '/api/me/articles',
  token,
})
const reviews = (token = editor) => ({ path: '/api/reviews', token })
type Side = ReturnType<typeof own>

const get = async (side: Side, id: number): Promise<Review> => (await api.call('GET', `${side.path}/${id}`, undefined, side.token)).body
const list = async (side: Side): Promise<ReviewSummary[]> => (await api.call('GET', side.path, undefined, side.token)).body
const change = async (side: Side, id: number, body: object = {}) => {
  const { title, text, about, pictureVersion, credits, revision } = await get(side, id)
  return (await api.call('PUT', `${side.path}/${id}`, { title, text, about, pictureVersion, credits, revision, ...body }, side.token)).status
}
const give = (side: Side, id: number, body: object = {}) => change(side, id, { isReady: true, ...body })
const act = async (side: Side, id: number, action: string, body: object = {}) => (await api.call('POST', `${side.path}/${id}/${action}`, { revision: (await get(side, id)).revision, ...body }, side.token)).status
const start = async (title = 'My season') => (await api.call('POST', '/api/me/articles', { title }, driver)).body.id as number
/** An article that the editors have. */
const submit = async (text = 'First version') => {
  const id = await start()
  expect(await give(own(), id, { text })).toBe(204)
  return id
}
const claimed = async (text?: string) => {
  const id = await submit(text)
  expect(await act(reviews(), id, 'claim')).toBe(204)
  return id
}
const open = async (id: number): Promise<Article> => (await api.call('GET', `/api/articles/${id}`)).body
const me = async (token: string): Promise<Me> => (await api.call('GET', '/api/me', undefined, token)).body
const allow = (user: string, posting: string, ...roles: string[]) => api.call('PUT', `/api/members/${ids[user]}/access`, { posting, roles }, boss)

beforeAll(async () => {
  api = await startApi()
  ;[boss, driver, editor] = [await api.signIn(BOSS), await api.signIn(SPEEDY), await api.signIn(ROOKIE)]
  ids = Object.fromEntries((await api.call('GET', '/api/members', undefined, boss)).body.map((m: Member) => [m.username, m.id]))
  data = (await api.call('GET', '/api/league')).body
  ;[driverId, editorDriverId] = data.drivers.map((d) => d.id)
  await api.call('PUT', `/api/members/${ids.speedy}/driver`, { driverId }, boss)
  await api.call('PUT', `/api/members/${ids.rookie}/driver`, { driverId: editorDriverId }, boss)
  await allow('rookie', 'free', 'editor')
})
beforeEach(async () => {
  await api.env.DB.batch(['DELETE FROM articles', 'DELETE FROM messages', 'DELETE FROM announced', 'DELETE FROM notifications'].map((s) => api.env.DB.prepare(s)))
  api.messages.length = 0
})
afterAll(() => api.stop())

describe('articles by drivers', () => {
  it('can be written by every confirmed driver who is not banned', async () => {
    expect((await api.call('POST', '/api/me/articles', { title: 'x' }, boss)).status).toBe(403)
    expect((await api.call('POST', '/api/me/articles', { title: 'x' })).status).toBe(401)
    await allow('speedy', 'approval')
    const id = await start()
    await allow('speedy', 'blocked')
    expect((await api.call('POST', '/api/me/articles', { title: 'x' }, driver)).status).toBe(403)
    expect(await change(own(), id, { text: 'x' })).toBe(403)
    await allow('speedy', 'free')
    expect(await change(own(), id, { text: 'x' })).toBe(204)
  })

  it('are private until they are sent to the editors', async () => {
    const id = await start('Secret')
    await change(own(), id, { text: 'Not ready' })
    expect(await list(own())).toMatchObject([{ id, title: 'Secret', status: 'draft', lastAction: null }])
    for (const token of [boss, editor]) {
      expect(await list(reviews(token))).toEqual([])
      expect((await api.call('GET', `/api/reviews/${id}`, undefined, token)).status).toBe(404)
      expect((await api.call('GET', `/api/me/articles/${id}`, undefined, token)).status).toBe(404)
      expect((await api.call('GET', '/api/drafts', undefined, token)).body).toEqual([])
      expect((await api.call('GET', `/api/drafts/${id}`, undefined, token)).status).toBe(409)
    }
    expect((await api.call('GET', `/api/articles/${id}`)).status).toBe(404)
    expect(await give(own(), id, { text: ' ' })).toBe(400)
    expect(await give(own(), id)).toBe(204)
    expect(await list(reviews())).toMatchObject([{ id, status: 'submitted', author: data.drivers[0].name, lastAction: 'submitted' }])
    // It can't change while an editor reads it.
    expect(await change(own(), id, { text: 'Too late' })).toBe(409)
    expect((await api.call('GET', '/api/reviews', undefined, driver)).status).toBe(403)
  })

  it('can be published right away by the editor who claimed it, with only the driver as author', async () => {
    const id = await submit('Perfect')
    expect((await me(editor)).todo).toMatchObject({ articles: 1, reviews: 0 })
    expect((await me(driver)).todo).toMatchObject({ articles: 0, reviews: 0 })
    expect(await act(reviews(), id, 'publish')).toBe(409)
    expect(await act(reviews(), id, 'claim')).toBe(204)
    expect((await me(editor)).todo).toMatchObject({ articles: 0, reviews: 1 })
    expect(await change(reviews(boss), id, { text: 'x' })).toBe(409)
    expect(await act(reviews(boss), id, 'publish')).toBe(409)
    expect(await act(own(), id, 'cancel')).toBe(409)
    expect(await act(own(), id, 'accept')).toBe(409)

    expect(await act(reviews(), id, 'publish')).toBe(204)
    expect(await open(id)).toMatchObject({ text: 'Perfect', authorDriverId: driverId, editorDriverIds: [], isByDriver: true })
    expect((await get(own(), id)).status).toBe('published')
    expect((await me(editor)).todo).toMatchObject({ articles: 0, reviews: 0 })
  })

  it('go back to the driver with the changes of the editor, and are published when the driver accepts', async () => {
    const id = await claimed()
    const about = [{ type: 'race', id: data.races[0].id }]
    expect(await change(reviews(), id, { text: 'Half' })).toBe(204)
    // The driver doesn't see what is not finished.
    expect(await get(own(), id)).toMatchObject({ text: 'First version', isMine: false, status: 'claimed' })
    // What the editor published would not be what the driver wrote or agreed with.
    expect(await give(reviews(), id, { title: 'Better title', text: 'Second version', about, wantsCredit: true, note: 'Nice!' })).toBe(204)
    expect(await act(reviews(), id, 'publish')).toBe(409)
    expect((await me(driver)).returnedArticles).toBe(1)

    const returned = await get(own(), id)
    expect(returned).toMatchObject({
      status: 'returned',
      isMine: true,
      title: 'Better title',
      previous: { title: 'My season', text: 'First version', about: [], credits: [] },
      latest: { title: 'Better title', text: 'Second version', about, credits: [ids.rookie] },
      steps: [{ action: 'submitted', userId: ids.speedy }, { action: 'returned', userId: ids.rookie, name: data.drivers[1].name, note: 'Nice!' }],
    })
    // What the driver typed but didn't send is not what both agree about.
    await change(own(), id, { text: 'Something else' })
    expect(await act(own(), id, 'accept')).toBe(204)
    expect(await open(id)).toMatchObject({ title: 'Better title', text: 'Second version', about, authorDriverId: driverId, editorDriverIds: [editorDriverId] })
    expect((await me(driver)).returnedArticles).toBe(0)
  })

  it('go on for as long as they don’t agree, also about the credits', async () => {
    const id = await claimed()
    expect(await give(reviews(), id)).toBe(409)
    expect(await give(reviews(), id, { text: 'Second version', wantsCredit: true })).toBe(204)
    expect(await give(own(), id)).toBe(409)
    // Nobody can name someone who didn't ask for it.
    expect(await give(own(), id, { text: 'Third version', credits: [ids.boss] })).toBe(204)

    expect(await list(reviews())).toMatchObject([{ id, status: 'submitted', editor: null }])
    expect(await act(reviews(boss), id, 'claim')).toBe(204)
    expect(await get(reviews(boss), id)).toMatchObject({ isMine: true, canBeCredited: false, credits: [], previous: { text: 'Second version', credits: [ids.rookie] }, latest: { text: 'Third version', credits: [] } })
    // Without a driver there is no name to show.
    expect(await give(reviews(boss), id, { text: 'x', wantsCredit: true })).toBe(409)
    expect(await act(reviews(boss), id, 'publish')).toBe(204)
    expect(await open(id)).toMatchObject({ text: 'Third version', editorDriverIds: [] })
    // Still visible for those who worked on it.
    expect((await get(own(), id)).steps.map((s) => [s.userId, s.action])).toEqual([[ids.speedy, 'submitted'], [ids.rookie, 'returned'], [ids.speedy, 'submitted'], [ids.boss, 'published']])
  })

  it('can be sent back with only a message', async () => {
    const id = await claimed()
    expect(await give(reviews(), id, { note: 'Which race was this?' })).toBe(204)
    expect(await give(own(), id, { note: 'The last one' })).toBe(204)
    expect((await get(own(), id)).steps.map((s) => s.note)).toEqual([null, 'Which race was this?', 'The last one'])
  })

  it('can be rejected, and sent in again', async () => {
    const id = await claimed()
    await change(reviews(), id, { text: 'Half done' })
    expect(await act(reviews(), id, 'reject', { note: 'Too short' })).toBe(204)
    expect(await list(reviews())).toEqual([])
    expect(await get(own(), id)).toMatchObject({ status: 'draft', isMine: true, text: 'First version', steps: [{}, { action: 'rejected', note: 'Too short' }] })
    expect(await give(own(), id, { text: 'Longer version' })).toBe(204)
    expect(await get(reviews(), id)).toMatchObject({ status: 'submitted', text: 'Longer version', previous: { text: 'First version' } })
  })

  it('can be taken back by the driver', async () => {
    const id = await submit()
    expect((await api.call('DELETE', `/api/me/articles/${id}`, undefined, driver)).status).toBe(409)
    expect(await act(own(), id, 'cancel')).toBe(204)
    expect(await act(own(), id, 'cancel')).toBe(409)
    expect((await api.call('GET', `/api/reviews/${id}`, undefined, editor)).status).toBe(404)

    await give(own(), id)
    await act(reviews(), id, 'claim')
    await give(reviews(), id, { text: 'Second version' })
    expect(await act(own(), id, 'cancel')).toBe(204)
    expect(await get(own(), id)).toMatchObject({ status: 'draft', text: 'Second version' })
    expect((await api.call('DELETE', `/api/me/articles/${id}`, undefined, driver)).status).toBe(204)
    expect(await list(own())).toEqual([])
  })

  it('can go to another editor, without what was not finished', async () => {
    const id = await claimed()
    await change(reviews(), id, { text: 'Half done' })
    expect(await act(reviews(boss), id, 'claim')).toBe(204)
    expect(await get(reviews(boss), id)).toMatchObject({ isMine: true, text: 'First version' })
    expect(await act(reviews(), id, 'release')).toBe(409)
    expect(await act(reviews(boss), id, 'release')).toBe(204)
    expect(await get(reviews(), id)).toMatchObject({ status: 'submitted', editor: null })
  })

  it('need no review any more once the driver is an editor', async () => {
    await allow('speedy', 'free', 'editor')
    const id = await submit()
    expect(await list(reviews(driver))).toEqual([])
    expect((await me(driver)).todo.articles).toBe(0)
    expect(await act(reviews(driver), id, 'claim')).toBe(403)
    for (const [method, path] of [['PUT', ''], ['DELETE', ''], ['PUT', '/picture'], ['DELETE', '/picture']]) {
      const body = path ? (method === 'PUT' ? PNG : undefined) : { title: 'x', text: 'x', about: [], revision: 2, isPublished: true }
      expect((await api.call(method, `/api/articles/${id}${path}`, method === 'DELETE' ? undefined : body, driver)).status).toBe(409)
    }
    expect((await api.call('GET', `/api/articles/${id}`)).status).toBe(404)

    // Not while another editor works on it.
    await act(reviews(), id, 'claim')
    expect(await act(own(), id, 'convert')).toBe(409)
    await act(reviews(), id, 'release')
    expect(await act(own(), id, 'convert')).toBe(204)
    expect(await list(reviews())).toEqual([])
    expect(await list(own())).toMatchObject([{ id, status: 'draft', needsReview: false }])
    const { revision } = (await api.call('GET', `/api/drafts/${id}`, undefined, driver)).body
    expect((await api.call('PUT', `/api/articles/${id}`, { title: 'Mine', text: 'x', about: [], revision, isPublished: true }, driver)).status).toBe(204)
    expect(await open(id)).toMatchObject({ title: 'Mine', authorDriverId: driverId, isByDriver: false })
    expect(await list(own())).toMatchObject([{ id, status: 'published' }])
    await allow('speedy', 'free')
    expect(await list(own())).toEqual([])
  })

  it('can’t skip the review without being an editor', async () => {
    const id = await start()
    expect(await act(own(), id, 'convert')).toBe(403)
    expect(await list(own())).toMatchObject([{ id, needsReview: true }])
  })

  it('can be taken offline for a correction, and keep their date', async () => {
    const id = await claimed()
    await act(reviews(), id, 'publish')
    await api.env.DB.prepare("UPDATE article_steps SET created_at = 1000 WHERE action = 'published'").run()
    expect(await act(reviews(boss), id, 'reopen')).toBe(204)
    expect((await api.call('GET', `/api/articles/${id}`)).status).toBe(404)
    await give(reviews(boss), id, { text: 'Corrected' })
    expect(await act(own(), id, 'accept')).toBe(204)
    expect(await open(id)).toMatchObject({ text: 'Corrected', publishedAt: 1000 })
  })

  it('refuse work that would undo that of someone else', async () => {
    const id = await start()
    const { revision } = await get(own(), id)
    await change(own(), id, { text: 'First' })
    expect(await change(own(), id, { text: 'Second', revision })).toBe(409)
    expect((await get(own(), id)).text).toBe('First')
    // At the same moment, only one of them wins.
    await give(own(), id)
    const body = { revision: (await get(reviews(), id)).revision }
    const results = await Promise.all([editor, boss].map((token) => api.call('POST', `/api/reviews/${id}/claim`, body, token)))
    expect(results.map((r) => r.status).sort()).toEqual([204, 409])
    expect((await api.call('POST', `/api/reviews/${id}/explode`, { revision: body.revision + 1 }, boss)).status).toBe(404)
  })

  it('keep the picture of each version, and no others', async () => {
    const upload = async (side: Side, id: number, last: number) => (await api.call('POST', `${side.path}/${id}/pictures`, Uint8Array.from([...PNG, last]), side.token)).body.version as string
    const count = () => api.env.DB.prepare('SELECT COUNT(*) AS n FROM article_pictures').first<number>('n')
    const id = await start()
    await upload(own(), id, 1)
    const first = await upload(own(), id, 2)
    expect(await count()).toBe(1)
    expect(await give(own(), id, { text: 'x', pictureVersion: 'abc' })).toBe(409)
    expect(await give(own(), id, { text: 'x', pictureVersion: first })).toBe(204)
    expect((await api.call('POST', `/api/me/articles/${id}/pictures`, PNG, driver)).status).toBe(409)
    await act(reviews(), id, 'claim')
    const second = await upload(reviews(), id, 3)
    expect(await give(reviews(), id, { pictureVersion: second })).toBe(204)
    expect(await get(own(), id)).toMatchObject({ previous: { pictureVersion: first }, latest: { pictureVersion: second } })
    for (const version of [first, second]) expect((await api.send(`/api/pictures/${version}`)).status).toBe(200)
    await act(own(), id, 'accept')
    expect((await open(id)).pictureVersion).toBe(second)
  })

  it('do not see it as a change when something they are about is deleted', async () => {
    const { body } = await api.call('POST', '/api/races', { seasonId: data.seasons[0].id, title: 'Gone' }, boss)
    const id = await start()
    await give(own(), id, { text: 'x', about: [{ type: 'race', id: body.id }] })
    await api.call('DELETE', `/api/races/${body.id}`, undefined, boss)
    await act(reviews(), id, 'claim')
    expect((await get(reviews(), id)).latest!.about).toEqual([])
    expect(await give(reviews(), id)).toBe(409)
    expect(await act(reviews(), id, 'publish')).toBe(204)
  })

  it('give a private message about what editors do with them, for drivers who asked for that', async () => {
    const choose = (on: object) => api.call('PUT', '/api/me/notifications', on, driver)
    const pending = async (token = editor) => (await api.call('GET', '/api/messages', undefined, token)).body as { id: number; kind: string }[]
    const send = async () => {
      for (const { id } of await pending()) await api.call('POST', `/api/messages/${id}/send`, undefined, editor)
      return api.messages.splice(0).map((m) => [m.to, m.embeds[0].description, m.embeds[0].url.replace('https://site.test/league', ''), m.embeds[0].image !== undefined])
    }
    await api.call('PUT', '/api/discord/servers/200000000000000001', { channels: { article: null } }, boss)
    // Shown as it is, and not as formatting.
    const name = data.drivers[1].name.replaceAll('_', '\\_')

    await give(reviews(), await claimed(), { text: 'x' })
    expect(await pending()).toEqual([])

    expect((await choose({ progress: true, article: true })).status).toBe(204)
    expect((await me(driver)).notifications).toMatchObject({ progress: true, article: true, results: false })
    const id = await claimed()
    await change(reviews(), id, { text: 'Half' })
    expect(await pending()).toEqual([])
    await give(reviews(), id, { text: 'Second version', note: 'Is *this* right?' })
    expect(await pending()).toMatchObject([{ kind: 'progress', driverId }])
    // Only editors make these.
    expect(await pending(driver)).toEqual([])
    expect(await send()).toEqual([['speedy', `**${name} sent your article back to you.**\nIs \\*this\\* right?`, `/me/articles/${id}`, false]])

    // Every time again, also without a message from the editor.
    const again = async (action: () => Promise<number>) => {
      await give(own(), id, { note: 'Again' })
      await act(reviews(), id, 'claim')
      expect(await action()).toBe(204)
    }
    await again(() => give(reviews(), id, { text: 'Third version' }))
    expect(await send()).toEqual([['speedy', `**${name} sent your article back to you.**`, `/me/articles/${id}`, false]])
    await again(() => act(reviews(), id, 'reject', { note: 'Too long' }))
    expect(await send()).toEqual([['speedy', `**${name} did not accept your article.**\nToo long`, `/me/articles/${id}`, false]])
    // That it is also about them is no news on top of that.
    await give(own(), id, { about: [{ type: 'driver', id: driverId }], note: 'x' })
    await act(reviews(), id, 'claim')
    await act(reviews(), id, 'publish')
    expect(await send()).toEqual([['speedy', `**${name} published your article.**`, `/articles/${id}`, true]])
    await act(reviews(), id, 'reopen')
    expect(await send()).toEqual([['speedy', `**${name} took your article offline to review it again.**`, `/me/articles/${id}`, false]])

    // Not when the driver was faster than the message, and not about what the driver does.
    await give(reviews(), id, { text: 'Last version' })
    await act(own(), id, 'accept')
    expect(await send()).toEqual([])
    expect(await pending()).toEqual([])
  })

  it('are news in Discord once the driver accepts', async () => {
    await api.call('PUT', '/api/discord/servers/200000000000000001', { channels: { article: NEWS } }, boss)
    const id = await claimed()
    expect((await get(reviews(), id)).willBePosted).toBe(true)
    await give(reviews(), id, { text: 'Second version' })
    expect((await api.call('PUT', `/api/articles/${id}/preview`, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), editor)).status).toBe(204)
    expect(api.messages).toEqual([])
    await act(own(), id, 'accept')
    expect(api.messages).toMatchObject([{ embeds: [{ title: 'My season', image: { url: expect.stringContaining(`/api/previews/articles/${id}`) } }] }])

    // Not again after a correction.
    await act(reviews(), id, 'reopen')
    await act(reviews(), id, 'publish')
    expect(api.messages).toHaveLength(1)
    expect((await api.call('GET', '/api/articles')).body.map((a: ArticleSummary) => a.id)).toEqual([id])
  })
})
