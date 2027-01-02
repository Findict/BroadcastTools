import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { LeagueData } from '../shared/league'
import { startApi, type Api } from './api'

const BOSS = '100000000000000001'
const SPEEDY = '100000000000000002'
const ROOKIE = '100000000000000003'
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

/** Other pictures than PNG, as each can only be there once. */
const PICTURES = new Map<number, string>()

let api: Api
let boss: string
let key: string

const league = async (): Promise<LeagueData> => (await api.call('GET', '/api/league')).body
const send = async (body: unknown, token = key) => api.call('POST', '/api/publish', body, token)

/** What the app would send for a season when it has exactly the same data. */
function fromSite(data: LeagueData, seasonId: number) {
  const races = data.races.filter((r) => r.seasonId === seasonId)
  const teams = data.teams.filter((t) => t.seasonId === seasonId)
  const entries = data.entries.filter((e) => e.seasonId === seasonId)
  const results = data.results.filter((r) => races.some((race) => race.id === r.raceId))
  const driverIds = new Set([...entries, ...results].map((x) => x.driverId))
  return structuredClone({
    season: data.seasons.find((s) => s.id === seasonId)!,
    scoringTables: data.scoringTables.filter((t) => races.some((r) => r.scoringTableId === t.id)),
    logos: data.logos.filter((l) => data.seasons.find((s) => s.id === seasonId)!.logoId === l.id || teams.some((t) => t.logoId === l.id)).map((l) => ({ ...l, image: null as string | null })),
    teams,
    drivers: data.drivers.filter((d) => driverIds.has(d.id)),
    entries,
    races: races.map((r) => ({ ...r, results: results.filter((x) => x.raceId === r.id) })),
  })
}

/** Looks first and then saves, just like the app. */
async function publish(app: ReturnType<typeof fromSite>) {
  const { version, missingLogos } = (await send(app)).body
  for (const logo of app.logos) if (missingLogos.includes(logo.id)) logo.image = PICTURES.get(logo.id) ?? PNG
  const saved = await send({ ...app, version })
  expect(saved.status).toBe(200)
  // Everything is in there now, so a second time has nothing left to do.
  expect((await send(app)).body.changes).toEqual([])
  return saved.body as { changes: { title: string; lines: string[] }[]; kept: { title: string; lines: string[] }[]; url: string }
}

beforeAll(async () => {
  api = await startApi()
  boss = await api.signIn(BOSS)
  const { code } = (await api.call('POST', '/api/me/keys', undefined, boss)).body
  expect(new URL(code).origin).toBe('https://api.test')
  key = new URL(code).hash.slice(1)
})
afterAll(() => api.stop())

describe('the key of the broadcasting app', () => {
  it('only works for publishing', async () => {
    expect((await api.call('GET', '/api/publish', undefined, key)).body).toEqual({ name: 'Boss (admin)', siteUrl: 'https://site.test/league' })
    expect((await api.call('GET', '/api/me', undefined, key)).status).toBe(401)
    expect((await api.call('POST', '/api/drivers', { name: 'No' }, key)).status).toBe(401)
    expect((await api.call('GET', '/api/publish', undefined, boss)).status).toBe(401)
  })

  it('stops working when its owner may not publish any more, or removes it', async () => {
    const speedy = await api.signIn(SPEEDY)
    const id = (await api.call('GET', '/api/me', undefined, speedy)).body.id
    await api.call('PUT', `/api/members/${id}/access`, { roles: ['broadcaster'], posting: 'free' }, boss)
    const own = new URL((await api.call('POST', '/api/me/keys', undefined, speedy)).body.code).hash.slice(1)
    expect((await api.call('GET', '/api/publish', undefined, own)).status).toBe(200)

    await api.call('PUT', `/api/members/${id}/access`, { roles: ['editor'], posting: 'free' }, boss)
    expect((await api.call('GET', '/api/publish', undefined, own)).status).toBe(403)

    await api.call('PUT', `/api/members/${id}/access`, { roles: ['broadcaster'], posting: 'free' }, boss)
    const [{ id: keyId, lastUsedAt }] = (await api.call('GET', '/api/me/keys', undefined, speedy)).body
    expect(lastUsedAt).toBeGreaterThan(0)
    await api.call('DELETE', `/api/me/keys/${keyId}`, undefined, boss)
    expect((await api.call('GET', '/api/publish', undefined, own)).status).toBe(200)
    await api.call('DELETE', `/api/me/keys/${keyId}`, undefined, speedy)
    expect((await api.call('GET', '/api/publish', undefined, own)).status).toBe(401)
  })

  it('is not kept anywhere', async () => {
    expect(JSON.stringify((await api.env.DB.prepare('SELECT * FROM app_keys').all()).results)).not.toContain(key)
  })
})

describe('publishing a season', () => {
  it('finds nothing to do when everything is the same, for every season', async () => {
    const data = await league()
    for (const season of data.seasons) {
      const { status, body } = await send(fromSite(data, season.id))
      expect([status, body.changes, body.kept]).toEqual([200, [], []])
    }
  })

  it('only shows what would change, until it is asked to save', async () => {
    const before = await league()
    const app = fromSite(before, 1)
    app.races[0].laps = 99
    const { body } = await send(app)
    expect(body.changes).toEqual([{ title: 'Races', lines: [`${app.races[0].title}: laps from ${before.races.find((r) => r.id === app.races[0].id)!.laps} to 99`] }])
    expect(await league()).toEqual(before)
  })

  it('adds the results of a race', async () => {
    const data = await league()
    const next = data.races.find((r) => r.seasonId !== 1 && !data.results.some((x) => x.raceId === r.id))!
    const app = fromSite(data, next.seasonId)
    const race = app.races.find((r) => r.id === next.id)!
    race.results = app.entries.slice(0, 5).map((e, i) => ({ raceId: 0, driverId: e.driverId, position: i + 1, status: i === 4 ? 'dnf' : 'finished', fastestLap: i === 2, teamId: e.teamId }) as const)

    const { changes, url } = await publish(app)
    const winner = data.drivers.find((d) => d.id === race.results[0].driverId)!.name
    expect(changes).toEqual([{ title: 'Results', lines: [`New: ${race.title}, 5 drivers, won by ${winner}`] }])
    expect(url).toBe(`https://site.test/league/seasons/${next.seasonId}`)
    expect((await league()).results.filter((r) => r.raceId === next.id)).toEqual(race.results.map((r) => ({ ...r, raceId: next.id })))

    // Two drivers swap places.
    ;[race.results[0].position, race.results[1].position] = [2, 1]
    expect((await publish(app)).changes).toEqual([{ title: 'Results', lines: [`${race.title}: corrected for 2 drivers`] }])
  })

  it('sees a new name as a change, and keeps what the app does not know', async () => {
    const data = await league()
    await api.call('PUT', '/api/races/1', { ...data.races.find((r) => r.id === 1)!, video: 'https://youtu.be/dQw4w9WgXcQ' }, boss)
    const app = fromSite(data, 1)
    const [driver, team] = [app.drivers[0], app.teams[0]]
    const [oldDriver, oldTeam] = [driver.name, team.name]
    driver.name = 'A new name'
    driver.flagCode = null
    team.name = 'New Racing'
    team.logoId = null
    app.races[0].title = 'Somewhere Else'

    const { changes } = await publish(app)
    expect(changes.map((c) => c.title)).toEqual(['Teams', 'Drivers', 'Races'])
    expect(changes[0].lines).toEqual([`${oldTeam}: name from ${oldTeam} to New Racing`])
    expect(changes[1].lines).toEqual([`${oldDriver}: name from ${oldDriver} to A new name`])

    const after = await league()
    expect(after.drivers).toHaveLength(data.drivers.length)
    expect(after.drivers.find((d) => d.id === driver.id)).toMatchObject({ name: 'A new name', flagCode: data.drivers.find((d) => d.id === driver.id)!.flagCode })
    expect(after.teams.find((t) => t.id === team.id)!.logoId).toBe(data.teams.find((t) => t.id === team.id)!.logoId)
    expect(after.races.find((r) => r.id === 1)).toMatchObject({ title: 'Somewhere Else', videoId: 'dQw4w9WgXcQ' })
  })

  it('adds a whole new season, with ids of its own', async () => {
    const before = await league()
    // Someone and something that were made on the site, so the app has other ids for them.
    const known = (await api.call('POST', '/api/drivers', { name: 'Made On The Site', nickname: 'Webby' }, boss)).body.id
    const app: ReturnType<typeof fromSite> = {
      season: { id: 500, title: 'Test Season 10', shortName: null, droppedRaces: 1, logoId: 701 },
      scoringTables: [{ id: 900, name: 'Brand new table', fastestLapPoints: 1, points: [5, 3, 1, 0, 0] }],
      logos: [{ id: 700, name: 'New logo', description: null, version: '', image: null }, { id: 701, name: 'SemiSlickRacing', description: null, version: '', image: null }],
      teams: [{ id: 800, seasonId: 0, name: 'Newcomers', color: '#112233', flagCode: 'nl', logoId: 700 }],
      drivers: [{ id: 146, name: 'made on the site', nickname: null, flagCode: 'be' }, { id: 147, name: 'Total Newcomer', nickname: null, flagCode: null }],
      entries: [{ seasonId: 0, driverId: 146, driverNumber: 7, teamId: 800 }, { seasonId: 0, driverId: 147, driverNumber: null, teamId: null }],
      races: [{ id: 600, seasonId: 0, title: 'First Race', roundNumber: 1, flagCode: 'nl', laps: 10, startTime: '2027-09-01 20:00:00', scoringTableId: 900, videoId: null, results: [{ raceId: 0, driverId: 147, position: 1, status: 'finished', fastestLap: true, teamId: 800 }] }],
    }
    const preview = (await send(app)).body
    expect(preview.missingLogos).toEqual([700])
    expect((await send({ ...app, version: preview.version })).status).toBe(400)

    const { changes, url } = await publish(app)
    expect(changes.map((c) => c.title)).toEqual(['Season', 'Scoring tables', 'Logos', 'Teams', 'Drivers', 'Who takes part', 'Races', 'Results'])

    const after = await league()
    const season = after.seasons.find((s) => s.title === 'Test Season 10')!
    expect(url).toBe(`https://site.test/league/seasons/${season.id}`)
    expect(season.logoId).toBe(before.seasons[0].logoId)
    expect(after.drivers).toHaveLength(before.drivers.length + 2)
    expect(after.drivers.find((d) => d.id === known)).toMatchObject({ nickname: 'Webby', flagCode: 'be' })
    const team = after.teams.find((t) => t.seasonId === season.id)!
    expect(after.entries).toContainEqual({ seasonId: season.id, driverId: known, driverNumber: 7, teamId: team.id })
    expect(after.scoringTables.at(-1)).toMatchObject({ name: 'Brand new table', points: [5, 3, 1] })
    const logo = after.logos.find((l) => l.id === team.logoId)!
    expect(Buffer.from(await (await api.send(`/api/logos/${logo.version}`)).arrayBuffer()).toString('base64')).toBe(PNG)

    // The next thing that is made on the site gets an id that is still free.
    expect((await api.call('POST', '/api/drivers', { name: 'After that' }, boss)).status).toBe(201)
  })

  it('changes the logo of a season, but not when an older app does not send one', async () => {
    const app = fromSite(await league(), 4)
    app.logos.push({ id: 702, name: 'Season logo', description: null, version: '', image: null })
    app.season.logoId = 702
    PICTURES.set(702, 'iVBORw0KGgoAAA==')
    expect((await publish(app)).changes).toEqual([{ title: 'Season', lines: [`${app.season.title}: logo from SemiSlickRacing to Season logo`] }, { title: 'Logos', lines: ['New: Season logo'] }])

    const { logoId, ...season } = app.season
    expect(logoId).toBe(702)
    expect((await send({ ...app, season })).body.changes).toEqual([])
    expect((await send({ ...app, season: { ...season, logoId: 12345 } })).status).toBe(400)
  })

  it('does not undo names that an admin approved', async () => {
    const app = fromSite(await league(), 5)
    const driver = app.drivers[0]
    const rookie = await api.signIn(ROOKIE)
    const id = (await api.call('GET', '/api/me', undefined, rookie)).body.id
    await api.call('PUT', `/api/members/${id}/driver`, { driverId: driver.id }, boss)
    await api.call('PUT', '/api/me/names', { name: 'Approved Name', nickname: 'Approved Too' }, rookie)
    expect((await api.call('PUT', `/api/members/${id}/names`, { name: 'Approved Name', nickname: 'Approved Too' }, boss)).status).toBe(204)

    const { body } = await send(app)
    expect(body.changes).toEqual([])
    expect(body.kept).toEqual([{ title: 'Approved names', lines: [`Approved Name, who is ${driver.name} in the app`] }])

    driver.flagCode = 'be'
    expect((await publish(app)).changes).toEqual([{ title: 'Drivers', lines: [expect.stringMatching(/^Approved Name: flag from/)] }])
    expect((await league()).drivers.find((d) => d.id === driver.id)).toMatchObject({ name: 'Approved Name', nickname: 'Approved Too', flagCode: 'be' })
  })

  it('does not undo a nationality that a driver chose', async () => {
    const app = fromSite(await league(), 5)
    const rookie = await api.signIn(ROOKIE)
    const { claim } = (await api.call('GET', '/api/me', undefined, rookie)).body
    const driver = app.drivers.find((d) => d.id === claim.driverId)!
    expect((await api.call('PUT', '/api/me/flag', { flagCode: 'jp' }, rookie)).status).toBe(204)

    const { body } = await send(app)
    expect(body.changes).toEqual([])
    expect(body.kept).toContainEqual({ title: 'Nationalities that drivers chose themselves', lines: [driver.name] })
    expect((await send({ ...app, drivers: app.drivers.map((d) => (d === driver ? { ...d, flagCode: null } : d)) })).body.kept).toEqual([])
  })

  it('never deletes, but tells what is only on the site', async () => {
    const data = await league()
    const app = fromSite(data, 2)
    const [race, driver] = [app.races.pop()!, app.entries.pop()!]
    app.races[0].results = []
    const { body } = await send(app)
    expect(body.changes).toEqual([])
    expect(body.kept).toContainEqual({ title: 'Races', lines: [race.title] })
    expect(body.kept).toContainEqual({ title: 'Results', lines: [app.races[0].title] })
    expect(body.kept).toContainEqual({ title: 'Who takes part', lines: [data.drivers.find((d) => d.id === driver.driverId)!.name] })
  })

  it('leaves the final order of the stewards alone, and tells about it', async () => {
    const data = await league()
    const race = data.races.find((r) => r.seasonId === 2)!
    const ids = data.results.filter((r) => r.raceId === race.id).sort((a, b) => a.position - b.position).map((r) => r.driverId)
    const order = [ids[1], ids[0], ...ids.slice(2)]
    expect((await api.call('PUT', `/api/races/${race.id}/order`, { order: order.map((driverId) => ({ driverId })), seen: ids.map((driverId) => ({ driverId })) }, boss)).status).toBe(204)

    const app = fromSite(await league(), 2)
    expect((await send(app)).body.changes).toEqual([])
    const results = app.races.find((r) => r.id === race.id)!.results
    results.find((r) => r.position === 3)!.position = 4
    results.findLast((r) => r.position === 4)!.position = 3
    const { kept } = await publish(app)
    expect(kept.map((k) => [k.title, k.lines])).toContainEqual(['Final order of the stewards, who have to check it again', [race.title]])
    const after = await league()
    expect(after.finalPositions.filter((f) => f.raceId === race.id)).toHaveLength(ids.length)
    expect(after.ordersToCheck).toEqual([race.id])
  })

  it('does not save when someone changed the site in the meantime', async () => {
    const app = fromSite(await league(), 2)
    app.season.droppedRaces = 3
    const { version } = (await send(app)).body
    await api.call('POST', '/api/drivers', { name: 'Just before' }, boss)
    const { status, body } = await send({ ...app, version })
    expect([status, body.error]).toEqual([409, 'The website has changed in the meantime. Please look at the changes again.'])
    expect((await league()).seasons.find((s) => s.id === 2)!.droppedRaces).not.toBe(3)
  })

  it('forgets a link when its driver is gone, instead of giving it to someone else', async () => {
    const added = (await api.call('POST', '/api/drivers', { name: 'Short stay' }, boss)).body.id
    await api.env.DB.prepare("INSERT INTO app_links VALUES ('driver', 990, ?)").bind(added).run()
    await api.call('DELETE', `/api/drivers/${added}`, undefined, boss)

    const app = fromSite(await league(), 3)
    app.drivers.push({ id: 991, name: 'Takes that id', nickname: null, flagCode: null })
    app.entries.push({ seasonId: 3, driverId: 991, driverNumber: 1, teamId: null })
    await publish(app)

    app.drivers = [...app.drivers.filter((d) => d.id !== 991), { id: 990, name: 'Someone else', nickname: null, flagCode: null }]
    app.entries.at(-1)!.driverId = 990
    await publish(app)
    expect((await league()).drivers.map((d) => d.name)).toEqual(expect.arrayContaining(['Takes that id', 'Someone else']))
  })

  it('refuses a season that makes no sense', async () => {
    const good = fromSite(await league(), 2)
    const bad = (change: (app: ReturnType<typeof fromSite>) => void) => {
      const app = structuredClone(good)
      change(app)
      return send(app)
    }
    const results = [
      await send({}),
      await send({ ...good, teams: 'x' }),
      await bad((a) => void a.drivers.pop()),
      await bad((a) => void (a.drivers[1].name = a.drivers[0].name)),
      await bad((a) => void (a.races[0].results[1].position = a.races[0].results[0].position)),
      await bad((a) => void (a.logos[0].image = 'aGVsbG8=')),
      await bad((a) => void (a.races[0].startTime = 'tomorrow')),
    ]
    expect(results.map((r) => r.status)).toEqual(results.map(() => 400))
    expect(results[4].body.error).toBe(`${good.races[0].title}: Two drivers have the same position.`)
  })
})

describe('results from the broadcasting app', () => {
  it('are news the first time', async () => {
    await api.call('PUT', '/api/discord/servers/200000000000000001', { channels: { results: '300000000000000003' } }, boss)
    const pending = async () => (await api.call('GET', '/api/messages', undefined, boss)).body
    const app = fromSite(await league(), (await league()).seasons[0].id)
    const last = app.races.findLast((r) => r.results.length > 3)!
    const startTime = new Date(Date.now() - 86_400_000).toISOString().slice(0, 19).replace('T', ' ')
    const race = { ...structuredClone(last), id: 987654, title: 'Yesterday', roundNumber: 99, startTime, results: [] as typeof last.results }
    app.races.push(race)
    await publish(app)
    expect(await pending()).toEqual([])

    race.results = last.results.map((r) => ({ ...r, raceId: race.id }))
    await publish(app)
    const added = (await league()).races.find((r) => r.title === 'Yesterday')!
    expect(await pending()).toEqual([{ id: expect.any(Number), kind: 'results', subjectId: added.id, driverId: null, server: 'Test group', hasPreview: false }])

    race.results = race.results.map((r, i) => ({ ...r, fastestLap: i === 1 && !r.fastestLap }))
    await publish(app)
    expect(await pending()).toHaveLength(1)
  })
})
