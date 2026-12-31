import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { routes } from '../api/index'
import type { LeagueData, Member } from '../shared/league'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'
const SPEEDY = '100000000000000002'
const ROOKIE = '100000000000000003'

let api: Api
let boss: string
let speedy: string
let rookie: string
let ids: Record<string, number>

const league = async (): Promise<LeagueData> => (await api.call('GET', '/api/league')).body
const me = async (token: string) => (await api.call('GET', '/api/me', undefined, token)).body
const members = async (): Promise<Member[]> => (await api.call('GET', '/api/members', undefined, boss)).body

beforeAll(async () => {
  api = await startApi()
  ;[boss, speedy, rookie] = [await api.signIn(BOSS), await api.signIn(SPEEDY), await api.signIn(ROOKIE)]
  ids = Object.fromEntries((await members()).map((m) => [m.username, m.id]))
})
afterAll(() => api.stop())

describe('signing in', () => {
  it('makes the owner admin, and nobody else', async () => {
    expect(await me(boss)).toMatchObject({ name: 'Boss (admin)', roles: ['admin'], claim: null })
    expect(await me(speedy)).toMatchObject({ name: 'Speedy', roles: [] })
    expect(await me(rookie)).toMatchObject({ name: 'rookie', roles: [] })
  })

  it('goes back to the site and nowhere else', async () => {
    const { back } = await api.visitDiscord(SPEEDY)
    expect(back.origin + back.pathname).toBe('https://site.test/league/login')
  })

  it('needs the secret of the browser that started it', async () => {
    const { code, verifier } = await api.visitDiscord(SPEEDY)
    expect((await api.call('POST', '/api/auth/session', { code, verifier: 'x'.repeat(43) })).status).toBe(400)
    expect((await api.call('POST', '/api/auth/session', { code, verifier })).status).toBe(200)
    expect((await api.call('POST', '/api/auth/session', { code, verifier })).status).toBe(400)
  })

  it('refuses an answer of Discord that is unknown or used before', async () => {
    const { callback } = await api.visitDiscord(SPEEDY)
    expect((await api.send(callback.pathname + callback.search)).headers.get('Location')).toContain('#error=expired')
    expect((await api.send('/api/auth/callback?code=code-1&state=made-up')).headers.get('Location')).toContain('#error=expired')
  })

  it('refuses a code that Discord does not know', async () => {
    expect((await api.visitDiscord('999')).back.hash).toBe('#error=discord')
  })

  it('stops working after signing out, and when it is too old', async () => {
    const token = await api.signIn(SPEEDY)
    await api.call('DELETE', '/api/auth/session', undefined, token)
    expect((await api.call('GET', '/api/me', undefined, token)).status).toBe(401)

    const old = await api.signIn(ROOKIE)
    await api.env.DB.prepare('UPDATE sessions SET expires_at = 1 WHERE user_id = ? AND expires_at = (SELECT MAX(expires_at) FROM sessions WHERE user_id = ?)').bind(ids.rookie, ids.rookie).run()
    expect((await api.call('GET', '/api/me', undefined, old)).status).toBe(401)
    rookie = await api.signIn(ROOKIE)
  })

  it('keeps no token that could be used', async () => {
    const { results } = await api.env.DB.prepare('SELECT token_hash FROM sessions').all()
    expect(results.length).toBeGreaterThan(0)
    expect(JSON.stringify(results)).not.toContain(boss)
  })
})

describe('roles', () => {
  const example = (path: string) => path.replaceAll(':', '999999').replaceAll('*', 'x')

  it('only lets visitors read', () => {
    const writing = routes.filter(([method, path, access]) => access === 'public' && !['GET', 'HEAD'].includes(method) && !path.startsWith('/api/auth/'))
    expect(writing).toEqual([])
  })

  it.each(routes.filter(([, , access]) => access !== 'public').map(([method, path, access]) => [method, path, access]))('%s %s is for %s', async (method, path, access) => {
    expect((await api.call(method, example(path))).status).toBe(401)
    expect((await api.call(method, example(path), undefined, 'x'.repeat(43))).status).toBe(401)
    // The app has a key of its own, see publish.test.ts.
    if (access !== 'user') expect((await api.call(method, example(path), undefined, speedy)).status).toBe(access === 'app' ? 401 : 403)
  })

  const allow = (user: number, ...list: string[]) => api.call('PUT', `/api/members/${user}/access`, { roles: list, posting: 'free' }, boss)

  it.each([
    ['steward', ['submit', 'results']],
    ['broadcaster', ['submit']],
    ['editor', ['writing']],
    ['admin', ['submit', 'results', 'writing', 'admin']],
  ])('only lets a %s do %s', async (role, allowed) => {
    expect((await allow(ids.speedy, role)).status).toBe(204)
    for (const [method, path, access] of routes) {
      if (access === 'public' || access === 'user' || access === 'app') continue
      const { status } = await api.call(method, example(path), undefined, speedy)
      if (allowed.includes(access)) expect(status, `${method} ${path}`).not.toBe(403)
      else expect(status, `${method} ${path}`).toBe(403)
    }
    await allow(ids.speedy)
    expect((await me(speedy)).roles).toEqual([])
  })

  it('lets someone have more than one, and lose them again', async () => {
    await allow(ids.speedy, 'steward', 'editor', 'steward')
    expect((await me(speedy)).roles.sort()).toEqual(['editor', 'steward'])
    const added = await api.call('POST', '/api/drivers', { name: 'By a steward' }, speedy)
    expect(added.status).toBe(201)
    expect((await api.call('DELETE', `/api/drivers/${added.body.id}`, undefined, speedy)).status).toBe(204)
    expect((await api.call('PUT', `/api/members/${ids.speedy}/access`, { roles: ['admin'], posting: 'free' }, speedy)).status).toBe(403)
    await allow(ids.speedy)
    expect((await api.call('POST', '/api/drivers', { name: 'Not any more' }, speedy)).status).toBe(403)
  })

  it('refuses roles that do not exist, and keeps the old ones', async () => {
    await allow(ids.speedy, 'editor')
    for (const list of [['king'], [1], 'admin', undefined]) expect((await api.call('PUT', `/api/members/${ids.speedy}/access`, { roles: list, posting: 'free' }, boss)).status).toBe(400)
    expect((await me(speedy)).roles).toEqual(['editor'])
    await allow(ids.speedy)
  })

  it('never takes the rights of the owner', async () => {
    expect((await allow(ids.boss)).status).toBe(409)
    expect((await allow(ids.boss, 'admin')).status).toBe(204)
  })

  it('only accepts the site itself in a browser', async () => {
    expect((await api.send('/api/league', { headers: { Origin: 'https://evil.test' } })).headers.get('Access-Control-Allow-Origin')).toBe('https://site.test')
  })
})

describe('claims', () => {
  const claim = (token: string, driverId: number) => api.call('POST', '/api/me/claim', { driverId }, token)
  const link = (user: number, driverId: number | null) => api.call('PUT', `/api/members/${user}/driver`, { driverId }, boss)

  it('goes from provisional to confirmed', async () => {
    expect((await claim(speedy, 50)).status).toBe(204)
    expect((await me(speedy)).claim).toEqual({ driverId: 50, status: 'provisional' })
    expect((await link(ids.speedy, 50)).status).toBe(204)
    expect((await me(speedy)).claim).toEqual({ driverId: 50, status: 'confirmed' })
  })

  it('allows one profile per user and one user per profile', async () => {
    expect((await claim(speedy, 51)).status).toBe(409)
    expect((await claim(rookie, 50)).status).toBe(409)
    expect((await link(ids.rookie, 50)).status).toBe(409)
    expect((await api.call('GET', '/api/claims', undefined, rookie)).body).toEqual([50])
  })

  it('can be released and rejected', async () => {
    expect((await api.call('DELETE', '/api/me/claim', undefined, speedy)).status).toBe(204)
    expect((await claim(rookie, 50)).status).toBe(204)
    expect((await link(ids.rookie, null)).status).toBe(204)
    expect((await me(rookie)).claim).toBeNull()
  })

  it('lets an admin link anyone who signed in', async () => {
    expect((await link(ids.rookie, 12)).status).toBe(204)
    expect((await link(ids.rookie, 13)).status).toBe(204)
    expect((await me(rookie)).claim).toEqual({ driverId: 13, status: 'confirmed' })
    expect((await link(ids.rookie, 999999)).status).toBe(404)
    expect((await link(999999, 14)).status).toBe(404)
  })

  it('does not show to visitors who claimed what', async () => {
    const text = JSON.stringify(await league())
    for (const secret of [SPEEDY, 'speedy', 'rookie', 'claim']) expect(text).not.toContain(secret)
  })
})

describe('changing the league', () => {
  const post = async (path: string, body: unknown) => (await api.call('POST', path, body, boss)).body.id as number
  const put = (path: string, body: unknown) => api.call('PUT', path, body, boss)
  const remove = (path: string) => api.call('DELETE', path, undefined, boss)
  const result = (driverId: number, position: number, more = {}) => ({ driverId, position, status: 'finished', fastestLap: false, teamId: null, ...more })

  it('builds a whole season and takes it down again', async () => {
    const before = await league()
    const table = await post('/api/scoring-tables', { name: 'New', fastestLapPoints: 2, points: [5, 3, 1] })
    const season = await post('/api/seasons', { title: 'Season X', shortName: 'X', droppedRaces: 0 })
    const team = await post('/api/teams', { seasonId: season, name: 'Team X', color: '#123abc', flagCode: 'gb', logoId: 1 })
    const race = await post('/api/races', { seasonId: season, title: 'X Grand Prix', roundNumber: 1, flagCode: 'nl', laps: 10, startTime: '2030-01-01 19:00:00', scoringTableId: table })
    const [a, b] = [await post('/api/drivers', { name: 'Driver A', flagCode: 'gb-sct' }), await post('/api/drivers', { name: 'Driver B' })]
    expect((await put(`/api/seasons/${season}/drivers/${a}`, { driverNumber: 7, teamId: team })).status).toBe(204)
    expect((await put(`/api/seasons/${season}/drivers/${b}`, { driverNumber: null, teamId: null })).status).toBe(204)
    expect((await put(`/api/races/${race}/results`, { results: [result(b, 1, { fastestLap: true }), result(a, 2, { status: 'dnf', teamId: team })] })).status).toBe(204)

    const data = await league()
    expect(data.scoringTables.find((t) => t.id === table)).toEqual({ id: table, name: 'New', fastestLapPoints: 2, points: [5, 3, 1] })
    expect(data.results.filter((r) => r.raceId === race)).toEqual([
      { raceId: race, driverId: b, position: 1, status: 'finished', fastestLap: true, teamId: null },
      { raceId: race, driverId: a, position: 2, status: 'dnf', fastestLap: false, teamId: team },
    ])

    // Nothing disappears that is still used.
    for (const path of [`seasons/${season}`, `teams/${team}`, `drivers/${a}`, `seasons/${season}/drivers/${a}`, `scoring-tables/${table}`]) {
      expect((await remove(`/api/${path}`)).status, path).toBe(409)
    }

    for (const path of [`races/${race}`, `seasons/${season}`, `drivers/${a}`, `drivers/${b}`, `scoring-tables/${table}`]) {
      expect((await remove(`/api/${path}`)).status, path).toBe(204)
    }
    expect(await league()).toEqual(before)
  })

  it('edits what is there', async () => {
    expect((await put('/api/drivers/50', { name: 'New name', nickname: ' The Voice ', flagCode: 'nl' })).status).toBe(204)
    expect((await league()).drivers.find((d) => d.id === 50)).toEqual({ id: 50, name: 'New name', nickname: 'The Voice', flagCode: 'nl' })
    expect((await put('/api/drivers/999999', { name: 'Nobody' })).status).toBe(404)
    expect((await put('/api/drivers/51', { name: 'NEW NAME' })).status).toBe(409)
  })

  it('refuses results that make no sense, and keeps the old ones', async () => {
    const { results, entries, races } = await league()
    const race = races.find((r) => r.seasonId === 1)!
    const drivers = entries.filter((e) => e.seasonId === 1).map((e) => e.driverId)
    const outsider = entries.find((e) => !drivers.includes(e.driverId))!.driverId
    const wrong = [
      [result(drivers[0], 1), result(drivers[0], 2)],
      [result(drivers[0], 1), result(drivers[1], 1)],
      [result(drivers[0], 1, { fastestLap: true }), result(drivers[1], 2, { fastestLap: true })],
      [result(outsider, 1)],
      [result(drivers[0], 1, { teamId: 999999 })],
      [result(drivers[0], 0)],
      [result(drivers[0], 1, { status: 'lost' })],
    ]
    for (const list of wrong) expect((await put(`/api/races/${race.id}/results`, { results: list })).status).toBe(400)
    expect((await league()).results).toEqual(results)
  })

  it.each([
    ['/api/drivers', { name: '  ' }],
    ['/api/drivers', { name: 'x'.repeat(101) }],
    ['/api/drivers', { name: 'Flag', flagCode: '../x' }],
    ['/api/drivers', []],
    ['/api/teams', { seasonId: 1, name: 'Colour', color: 'red;background:url(x)' }],
    ['/api/races', { seasonId: 1, title: 'Date', startTime: '2030-13-01 19:00:00' }],
    ['/api/scoring-tables', { name: 'Points', fastestLapPoints: 0, points: ['many'] }],
  ])('refuses invalid input for %s', async (path, body) => {
    expect((await api.call('POST', path, body, boss)).status).toBe(400)
  })

  it('stores a logo and serves it unchanged', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 255])
    const added = await api.call('POST', '/api/logos?name=Test&description=New', png, boss)
    expect(added.status).toBe(201)
    const logo = (await league()).logos.find((l) => l.id === added.body.id)!
    expect(logo).toMatchObject({ name: 'Test', description: 'New' })

    const image = await api.send(`/api/logos/${logo.version}`)
    expect(image.headers.get('Content-Type')).toBe('image/png')
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(png)

    expect((await api.call('POST', '/api/logos?name=Script', new TextEncoder().encode('<svg onload="alert(1)"/>'), boss)).status).toBe(400)
    expect((await api.call('POST', '/api/logos?name=Large', new Uint8Array(200_001), boss)).status).toBe(413)
  })

  it('gives a season a logo, until that is deleted', async () => {
    const before = await league()
    const ssr = before.logos.find((l) => l.name === 'SemiSlickRacing')!
    expect(before.seasons.filter((s) => s.id <= 9).map((s) => s.logoId)).toEqual(Array(9).fill(ssr.id))

    const logoId = (await api.call('POST', '/api/logos?name=Season', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 7]), boss)).body.id
    const id = await post('/api/seasons', { title: 'With a logo', droppedRaces: 0, logoId })
    expect((await league()).seasons.find((s) => s.id === id)!.logoId).toBe(logoId)
    expect((await put(`/api/seasons/${id}`, { title: 'With a logo', droppedRaces: 0, logoId: 99999 })).status).toBe(409)
    expect((await remove(`/api/logos/${logoId}`)).status).toBe(204)
    expect((await league()).seasons.find((s) => s.id === id)!.logoId).toBeNull()
  })

  it('only sends the data again after a change', async () => {
    const first = await api.send('/api/league')
    const again = () => api.send('/api/league', { headers: { 'If-None-Match': first.headers.get('ETag')! } })
    expect((await again()).status).toBe(304)
    await put('/api/drivers/50', { name: 'Findict' })
    expect((await again()).status).toBe(200)
  })
})

describe('the site itself', () => {
  const save = (body: unknown) => api.call('PUT', '/api/site', body, boss)

  it('starts with the invitation and logo that it always had', async () => {
    expect((await league()).site).toEqual({ discordUrl: 'https://discord.gg/cA9UVc282U', logoId: null })
  })

  it('can get another logo and invitation', async () => {
    const logoId = (await league()).logos[0].id
    expect((await save({ discordUrl: ' discord.com/invite/new-one ', logoId })).status).toBe(204)
    expect((await league()).site).toEqual({ discordUrl: 'https://discord.com/invite/new-one', logoId })
    expect((await save({ discordUrl: 'https://discord.gg/cA9UVc282U', logoId: null })).status).toBe(204)
    expect((await save({ discordUrl: 'https://discord.gg/cA9UVc282U', logoId: 99999 })).status).toBe(409)
  })

  it.each(['', 'javascript:alert(1)//discord.gg/abc', 'https://evil.test/discord.gg/abc', 'https://discord.gg.evil.test/abc', 'https://discord.gg/abc?x="onclick'])('refuses "%s" as an invitation', async (discordUrl) => {
    expect((await save({ discordUrl, logoId: null })).status).toBe(400)
  })
})

describe('a new driver', () => {
  const ask = (body: unknown, token = speedy) => api.call('PUT', '/api/me/new-driver', body, token)
  const approve = (body: unknown) => api.call('PUT', `/api/members/${ids.speedy}/new-driver`, body, boss)
  const wanted = { name: 'Brand New', flagCode: 'nl' }

  it('only appears once an admin approves it, and is theirs right away', async () => {
    const before = await league()
    expect((await ask({ ...wanted, name: 'First Try' })).status).toBe(204)
    // Without a nickname, whatever they send.
    expect((await ask({ ...wanted, nickname: 'The Champion' })).status).toBe(204)
    expect(await me(speedy)).toMatchObject({ claim: null, driverRequest: wanted })
    expect((await me(boss)).todo.newDrivers).toBe(1)
    expect((await me(speedy)).todo.newDrivers).toBe(0)
    expect(await league()).toEqual(before)

    expect((await approve({ ...wanted, name: 'First Try' })).status).toBe(409)
    const { status, body } = await approve(wanted)
    expect(status).toBe(201)
    expect(await me(speedy)).toMatchObject({ claim: { driverId: body.id, status: 'confirmed' }, driverRequest: null })
    const after = await league()
    expect(after.drivers.find((d) => d.id === body.id)).toEqual({ id: body.id, nickname: null, ...wanted })
    expect({ ...after, drivers: after.drivers.filter((d) => d.id !== body.id) }).toEqual(before)
    expect((await approve(wanted)).status).toBe(409)

    // Someone with a profile doesn't need another one.
    expect((await ask({ ...wanted, name: 'Second One' })).status).toBe(409)
    await api.call('DELETE', '/api/me/claim', undefined, speedy)
    expect((await api.call('DELETE', `/api/drivers/${body.id}`, undefined, boss)).status).toBe(204)
  })

  it('needs a name that nobody has, and a nationality', async () => {
    const { name } = (await league()).drivers[0]
    expect((await ask({ ...wanted, name: name.toUpperCase() })).status).toBe(409)
    for (const body of [{ name: 'No Flag' }, { ...wanted, name: ' ' }, { ...wanted, name: 'x'.repeat(41) }, { ...wanted, flagCode: '../x' }]) expect((await ask(body)).status).toBe(400)

    // Someone else can get that name while they wait.
    await ask(wanted)
    const { id } = (await api.call('POST', '/api/drivers', { name: 'brand new' }, boss)).body
    expect((await approve(wanted)).status).toBe(409)
    expect(await me(speedy)).toMatchObject({ claim: null, driverRequest: wanted })
    await api.call('DELETE', `/api/drivers/${id}`, undefined, boss)
  })

  it('can be withdrawn and rejected, and is gone when they turn out to be someone else', async () => {
    const isGone = async () => (await me(speedy)).driverRequest === null
    await ask(wanted)
    expect((await api.call('DELETE', '/api/me/new-driver', undefined, speedy)).status).toBe(204)
    expect(await isGone()).toBe(true)
    await ask(wanted)
    expect((await api.call('DELETE', `/api/members/${ids.speedy}/new-driver`, undefined, boss)).status).toBe(204)
    expect(await isGone()).toBe(true)
    await ask(wanted)
    expect((await api.call('POST', '/api/me/claim', { driverId: 70 }, speedy)).status).toBe(204)
    expect(await isGone()).toBe(true)
    await api.call('DELETE', '/api/me/claim', undefined, speedy)
    await ask(wanted)
    expect((await api.call('PUT', `/api/members/${ids.speedy}/driver`, { driverId: 70 }, boss)).status).toBe(204)
    expect(await isGone()).toBe(true)
    await api.call('DELETE', '/api/me/claim', undefined, speedy)
  })
})

describe('new names', () => {
  const ask = (body: unknown, token = rookie) => api.call('PUT', '/api/me/names', body, token)
  const link = (driverId: number | null) => api.call('PUT', `/api/members/${ids.rookie}/driver`, { driverId }, boss)
  const approve = (body: unknown) => api.call('PUT', `/api/members/${ids.rookie}/names`, body, boss)
  const driver = async (id: number) => (await league()).drivers.find((d) => d.id === id)!

  it('are only for someone with a confirmed profile', async () => {
    await link(null)
    expect((await ask({ name: 'Nobody' })).status).toBe(403)
    await api.call('POST', '/api/me/claim', { driverId: 60 }, rookie)
    expect((await ask({ name: 'Not yet' })).status).toBe(403)
    await link(60)
    expect((await ask({ name: 'Faster Rookie', nickname: 'The Rocket' })).status).toBe(204)
  })

  it('wait for an admin, and then only change their own driver', async () => {
    const before = await league()
    const old = before.drivers.find((d) => d.id === 60)!
    expect(old.name).not.toBe('Faster Rookie')
    expect((await me(rookie)).nameRequest).toEqual({ name: 'Faster Rookie', nickname: 'The Rocket' })
    expect((await members()).find((m) => m.id === ids.rookie)!.nameRequest).toEqual({ name: 'Faster Rookie', nickname: 'The Rocket' })
    expect((await api.call('PUT', `/api/members/${ids.rookie}/names`, { name: 'Faster Rookie', nickname: 'The Rocket' }, rookie)).status).toBe(403)

    // Not what someone changed it to after the admin looked.
    expect((await approve({ name: 'Something Else', nickname: null })).status).toBe(409)
    expect((await approve({ name: 'Faster Rookie', nickname: 'The Rocket' })).status).toBe(204)

    const after = await league()
    expect(after.drivers.find((d) => d.id === 60)).toEqual({ ...old, name: 'Faster Rookie', nickname: 'The Rocket' })
    expect(after.drivers.filter((d) => d.id !== 60)).toEqual(before.drivers.filter((d) => d.id !== 60))
    expect((await me(rookie)).nameRequest).toBeNull()
    expect((await approve({ name: 'Faster Rookie', nickname: 'The Rocket' })).status).toBe(409)
  })

  it('can not be those of someone else, or the same as now', async () => {
    expect((await ask({ name: (await driver(61)).name.toUpperCase() })).status).toBe(409)
    expect((await ask({ name: 'Faster Rookie', nickname: 'The Rocket' })).status).toBe(400)
    expect((await ask({ name: '  ' })).status).toBe(400)
  })

  it('can be withdrawn and rejected', async () => {
    await ask({ name: 'Faster Rookie' })
    expect((await api.call('DELETE', '/api/me/names', undefined, rookie)).status).toBe(204)
    expect((await me(rookie)).nameRequest).toBeNull()
    await ask({ name: 'Faster Rookie' })
    expect((await api.call('DELETE', `/api/members/${ids.rookie}/names`, undefined, boss)).status).toBe(204)
    expect((await me(rookie)).nameRequest).toBeNull()
    expect((await driver(60)).nickname).toBe('The Rocket')
  })

  it('are not needed for another nationality, which is only for a confirmed profile', async () => {
    const fly = (flagCode: unknown, token = rookie) => api.call('PUT', '/api/me/flag', { flagCode }, token)
    const before = await league()
    expect((await fly('jp')).status).toBe(204)
    const after = await league()
    expect(after.drivers).toEqual(before.drivers.map((d) => (d.id === 60 ? { ...d, flagCode: 'jp' } : d)))
    expect((await fly('nowhere')).status).toBe(400)
    expect((await fly(null)).status).toBe(204)
    expect((await driver(60)).flagCode).toBeNull()

    expect((await fly('jp', speedy)).status).toBe(403)
    await api.call('POST', '/api/me/claim', { driverId: 64 }, speedy)
    expect((await fly('jp', speedy)).status).toBe(403)
    await api.call('DELETE', '/api/me/claim', undefined, speedy)
  })

  it('never end up with another driver', async () => {
    await ask({ name: 'For Driver Sixty' })
    await link(62)
    expect((await me(rookie)).nameRequest).toBeNull()
    await ask({ name: 'For Driver Sixty-Two' })
    await api.call('DELETE', '/api/me/claim', undefined, rookie)
    await link(63)
    expect((await me(rookie)).nameRequest).toBeNull()
  })
})
