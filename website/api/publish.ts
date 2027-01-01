import type { Driver, Entry, LeagueData, Logo, Race, Result, ScoringTable, Season, Team } from '../shared/league'
import { Fields, HttpError, json, readBody, type Context } from './http'
import { getImageType, getLogoVersion, getLeagueData, MAX_LOGO_BYTES, readDriver, readLogo, readRace, readResults, readScoringTable, readSeason, readTeam, saveOr } from './league'
import { announce } from './messages'

/*
 * The broadcasting app sends a whole season, and this finds out what is different here.
 * First only to show that, and then again to save it.
 *
 * - Nothing is ever deleted: what the app doesn't have stays as it is.
 * - What the app leaves empty doesn't erase what was filled in here.
 * - Names of drivers that an admin approved here stay, as the app may still have the old ones.
 * - So do flags that drivers chose themselves.
 * - The final order of the stewards stays, as the app only sends the order on track.
 * - Rows are matched by name, and otherwise by "app_links". So a new name is a change, and not a second driver.
 */

type Kind = 'season' | 'scoringTable' | 'logo' | 'team' | 'driver' | 'race'

interface Change {
  title: string
  lines: string[]
}

interface AppLogo extends Logo {
  image: Uint8Array | null
}

/** With the ids of the app. */
interface AppSeason {
  season: Season
  scoringTables: ScoringTable[]
  /** Without a picture the first time: only those that aren't here yet have to be sent. */
  logos: AppLogo[]
  teams: Team[]
  drivers: Driver[]
  entries: Entry[]
  races: Race[]
  results: Result[]
}

/** Tells the app that its key works, and whose it is. */
export async function getConnection({ env, user }: Context) {
  const { name } = (await env.DB.prepare('SELECT COALESCE(display_name, username) AS name FROM users WHERE id = ?').bind(user!.id).first<{ name: string }>())!
  return json({ name, siteUrl: env.SITE_URL })
}

export async function publish(context: Context) {
  const { env, request } = context
  const body = await readBody(request)
  const app = await readAppSeason(body)
  const expected = body.optionalInt('version', 'The version')

  const [version, links, drivers] = await env.DB.batch([
    env.DB.prepare('SELECT version FROM data_version'),
    env.DB.prepare('SELECT kind, app_id, id FROM app_links'),
    env.DB.prepare('SELECT id, has_approved_names, has_own_flag FROM drivers WHERE has_approved_names = 1 OR has_own_flag = 1'),
  ])
  const current = (version.results[0] as { version: number }).version
  const chosen = drivers.results as { id: number; has_approved_names: number; has_own_flag: number }[]
  const own: Own = {
    names: new Set(chosen.filter((d) => d.has_approved_names).map((d) => d.id)),
    flags: new Set(chosen.filter((d) => d.has_own_flag).map((d) => d.id)),
  }
  const { changes, kept, seasonId, writes } = plan(await getLeagueData(env, current), links.results as unknown as Link[], app, own)

  const missingLogos = writes.newLogos.filter((l) => l.image === null).map((l) => l.appId)
  const url = seasonId === null ? null : `${env.SITE_URL}/seasons/${seasonId}`

  // Without a version they only want to see what would happen.
  if (expected === null || changes.length === 0) return json({ version: current, changes, kept, url, missingLogos })
  if (missingLogos.length > 0) throw new HttpError(400, 'The picture of a new logo is missing.')

  const { DB } = env
  const bind = (sql: string, rows: unknown[]) => DB.prepare(sql).bind(JSON.stringify(rows))
  const statements = [
    // Fails when something was changed since they looked, as there already is a row with this id.
    DB.prepare('INSERT INTO data_version (id, version) SELECT 1, 0 FROM data_version WHERE version <> ?').bind(expected),
    bind(
      `INSERT INTO scoring_tables (id, name, fastest_lap_points)
       SELECT value ->> 'id', value ->> 'name', value ->> 'fastestLapPoints' FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, fastest_lap_points = excluded.fastest_lap_points`,
      writes.scoringTables,
    ),
    bind("DELETE FROM scoring_points WHERE scoring_table_id IN (SELECT value ->> 'id' FROM json_each(?))", writes.scoringTables),
    bind("INSERT INTO scoring_points (scoring_table_id, position, points) SELECT t.value ->> 'id', p.key + 1, p.value FROM json_each(?) t, json_each(t.value, '$.points') p", writes.scoringTables),
    bind("UPDATE logos SET name = l.value ->> 'name', description = l.value ->> 'description' FROM json_each(?) l WHERE logos.id = l.value ->> 'id'", writes.renamedLogos),
    // One statement for all of them, as there is a limit to the number of statements. And to the number of values: 100.
    ...chunks(writes.newLogos, 15).map((logos) =>
      DB.prepare(`INSERT INTO logos (id, name, description, version, content_type, image) VALUES ${logos.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`).bind(
        ...logos.flatMap((l) => [l.id, l.name, l.description, l.version, getImageType(l.image!), l.image]),
      ),
    ),
    bind(
      `INSERT INTO seasons (id, title, short_name, dropped_races, logo_id)
       SELECT value ->> 'id', value ->> 'title', value ->> 'shortName', value ->> 'droppedRaces', value ->> 'logoId' FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET title = excluded.title, short_name = excluded.short_name, dropped_races = excluded.dropped_races, logo_id = excluded.logo_id`,
      writes.seasons,
    ),
    bind(
      `INSERT INTO teams (id, season_id, name, color, flag_code, logo_id)
       SELECT value ->> 'id', value ->> 'seasonId', value ->> 'name', value ->> 'color', value ->> 'flagCode', value ->> 'logoId' FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, color = excluded.color, flag_code = excluded.flag_code, logo_id = excluded.logo_id`,
      writes.teams,
    ),
    bind(
      `INSERT INTO drivers (id, name, nickname, flag_code)
       SELECT value ->> 'id', value ->> 'name', value ->> 'nickname', value ->> 'flagCode' FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, nickname = excluded.nickname, flag_code = excluded.flag_code`,
      writes.drivers,
    ),
    bind(
      `INSERT INTO entries (season_id, driver_id, driver_number, team_id)
       SELECT value ->> 'seasonId', value ->> 'driverId', value ->> 'driverNumber', value ->> 'teamId' FROM json_each(?) WHERE true
       ON CONFLICT (season_id, driver_id) DO UPDATE SET driver_number = excluded.driver_number, team_id = excluded.team_id`,
      writes.entries,
    ),
    // The video isn't mentioned, so it stays.
    bind(
      `INSERT INTO races (id, season_id, title, round_number, flag_code, laps, start_time, scoring_table_id)
       SELECT value ->> 'id', value ->> 'seasonId', value ->> 'title', value ->> 'roundNumber', value ->> 'flagCode', value ->> 'laps', value ->> 'startTime', value ->> 'scoringTableId' FROM json_each(?) WHERE true
       ON CONFLICT (id) DO UPDATE SET title = excluded.title, round_number = excluded.round_number, flag_code = excluded.flag_code, laps = excluded.laps, start_time = excluded.start_time, scoring_table_id = excluded.scoring_table_id`,
      writes.races,
    ),
    bind("DELETE FROM results WHERE race_id IN (SELECT value ->> 'raceId' FROM json_each(?))", writes.results),
    bind(
      `INSERT INTO results (race_id, driver_id, position, status, fastest_lap, team_id)
       SELECT value ->> 'raceId', value ->> 'driverId', value ->> 'position', value ->> 'status', value ->> 'fastestLap', value ->> 'teamId' FROM json_each(?)`,
      writes.results,
    ),
    // An id can come from something that was deleted, so older links to it are no longer true.
    bind("DELETE FROM app_links WHERE (kind, id) IN (SELECT value ->> 'kind', value ->> 'id' FROM json_each(?))", writes.links),
    bind("INSERT INTO app_links (kind, app_id, id) SELECT value ->> 'kind', value ->> 'app_id', value ->> 'id' FROM json_each(?) WHERE true ON CONFLICT (kind, app_id) DO UPDATE SET id = excluded.id", writes.links),
    ...announce(context, 'results'),
  ]
  await saveOr(env, 'This refers to something that no longer exists.', ...statements)

  return json({ version: current + 1, changes, kept, url, missingLogos })
}

interface Link {
  kind: Kind
  app_id: number
  id: number
}

/** The drivers who got something of their own choice here, which the app may not know yet. */
interface Own {
  names: Set<number>
  flags: Set<number>
}

/** Compares a season of the app with everything on the site. */
export function plan(data: LeagueData, allLinks: Link[], app: AppSeason, own: Own) {
  const changes: Change[] = []
  const kept: Change[] = []
  const links: Link[] = []

  /** Finds the row for each item of the app, or gives it a new id. Returns the ids by those of the app. */
  function match<T extends { id: number }>(kind: Kind, items: T[], here: T[], all: T[], key: (item: T) => string) {
    const ids = new Map<number, number>()
    const known = new Map(allLinks.filter((l) => l.kind === kind).map((l) => [l.app_id, l.id]))
    const free = new Map(here.map((row) => [row.id, row]))
    const take = (item: T, row: T | undefined) => {
      if (!row) return
      ids.set(item.id, row.id)
      free.delete(row.id)
    }

    // First everything with the same name, so a link never takes the row of something else.
    for (const item of items) take(item, [...free.values()].find((row) => key(row) === key(item)))
    for (const item of items) if (!ids.has(item.id)) take(item, free.get(known.get(item.id) ?? -1))

    let last = Math.max(0, ...all.map((row) => row.id))
    for (const item of items) if (!ids.has(item.id)) ids.set(item.id, ++last)

    for (const [appId, id] of ids) if (known.get(appId) !== id) links.push({ kind, app_id: appId, id })
    return { get: (appId: number | null) => (appId === null ? null : (ids.get(appId) ?? null)), rest: [...free.values()] }
  }

  /** What has to be written, with a line about each. */
  function compare<T extends object>(title: string, wanted: T[], find: (row: T) => T | undefined, name: (row: T) => string, fields: Partial<Record<keyof T, [label: string, show?: (value: never) => string]>>) {
    const lines: string[] = []
    const rows = wanted.filter((row) => {
      const old = find(row)
      if (!old) {
        lines.push(`New: ${name(row)}`)
        return true
      }
      const different = (Object.keys(fields) as (keyof T)[]).filter((field) => JSON.stringify(old[field]) !== JSON.stringify(row[field]))
      if (different.length === 0) return false
      const details = different.map((field) => {
        const [label, show = String] = fields[field] as [string, ((value: unknown) => string)?]
        const text = (value: unknown) => (value === null ? 'nothing' : show(value))
        return `${label} from ${text(old[field])} to ${text(row[field])}`
      })
      lines.push(`${name(old)}: ${details.join(', ')}`)
      return true
    })
    if (lines.length > 0) changes.push({ title, lines })
    return rows
  }

  const byId = <T extends { id: number }>(rows: T[]) => (row: T) => rows.find((r) => r.id === row.id)
  const byName = (row: { name: string }) => simplify(row.name)
  const nameOf = <T extends { id: number }>(rows: T[], extra: T[], text: (row: T) => string) => (id: number) => {
    const row = extra.find((r) => r.id === id) ?? rows.find((r) => r.id === id)
    return row ? text(row) : 'something else'
  }
  const name = (row: { name: string }) => row.name

  // Every row gets its id here, and what the app left empty is filled in with what is here already.
  const logoIds = match<Logo>('logo', app.logos, data.logos, data.logos, (l) => `${simplify(l.name)}\n${simplify(l.description ?? '')}`)
  const logos = app.logos.map((l) => ({ ...l, id: logoIds.get(l.id)!, appId: l.id }))
  // The site keeps its own copy of a picture that it already has, as those are made smaller.
  const isLogoHere = (l: Logo) => data.logos.some((old) => old.id === l.id)
  const samePicture = new Map(data.logos.map((l) => [l.version, l.id]))
  const newLogos = logos.filter((l) => !isLogoHere(l) && !samePicture.has(l.version))
  const logoId = (appId: number | null) => {
    const logo = logos.find((l) => l.id === logoIds.get(appId))
    return logo && !isLogoHere(logo) ? (samePicture.get(logo.version) ?? logo.id) : (logo?.id ?? null)
  }

  const logoName = nameOf<Logo>(data.logos, logos, (l) => [l.name, l.description].filter(Boolean).join(', '))

  const seasonIds = match('season', [app.season], data.seasons, data.seasons, (s) => simplify(s.title))
  const seasonId = seasonIds.get(app.season.id)!
  const isSeasonHere = data.seasons.some((s) => s.id === seasonId)
  const oldSeason = data.seasons.find((s) => s.id === seasonId)
  const season = { ...app.season, id: seasonId, shortName: app.season.shortName ?? oldSeason?.shortName ?? null, logoId: logoId(app.season.logoId) ?? oldSeason?.logoId ?? null }
  const seasons = compare('Season', [season], byId(data.seasons), (s) => s.title, { title: ['title'], shortName: ['short name'], droppedRaces: ['results that don\'t count'], logoId: ['logo', logoName] })

  const tableIds = match('scoringTable', app.scoringTables, data.scoringTables, data.scoringTables, byName)
  const tables = app.scoringTables.map((t) => ({ ...t, id: tableIds.get(t.id)!, points: trimPoints(t.points) }))
  const oldTables = data.scoringTables.map((t) => ({ ...t, points: trimPoints(t.points) }))
  const scoringTables = compare('Scoring tables', tables, byId(oldTables), name, { name: ['name'], fastestLapPoints: ['fastest lap'], points: ['points', (p: number[]) => p.join('–')] })

  const changedLogos = compare<Logo>('Logos', logos.filter((l) => isLogoHere(l) || !samePicture.has(l.version)), byId<Logo>(data.logos), name, { name: ['name'], description: ['description'] })

  const teamsHere = data.teams.filter((t) => t.seasonId === seasonId)
  const teamIds = match('team', app.teams, teamsHere, data.teams, byName)
  const allTeams = app.teams.map((t): Team => {
    const id = teamIds.get(t.id)!
    const old = teamsHere.find((o) => o.id === id)
    return { ...t, id, seasonId, color: t.color ?? old?.color ?? null, flagCode: t.flagCode ?? old?.flagCode ?? null, logoId: logoId(t.logoId) ?? old?.logoId ?? null }
  })
  const teams = compare('Teams', allTeams, byId(teamsHere), name, {
    name: ['name'], color: ['colour'], flagCode: ['flag'], logoId: ['logo', logoName],
  })

  const driverIds = match('driver', app.drivers, data.drivers, data.drivers, byName)
  const allDrivers = app.drivers.map((d): Driver => {
    const id = driverIds.get(d.id)!
    const old = data.drivers.find((o) => o.id === id)
    const names = old && own.names.has(id) ? { name: old.name, nickname: old.nickname } : { name: d.name, nickname: d.nickname ?? old?.nickname ?? null }
    return { ...d, id, ...names, flagCode: old && own.flags.has(id) ? old.flagCode : (d.flagCode ?? old?.flagCode ?? null) }
  })
  const drivers = compare('Drivers', allDrivers, byId(data.drivers), name, { name: ['name'], nickname: ['nickname'], flagCode: ['flag'] })
  const driverName = nameOf(data.drivers, allDrivers, name)
  const teamName = nameOf(teamsHere, allTeams, name)

  const entriesHere = data.entries.filter((e) => e.seasonId === seasonId)
  const allEntries = app.entries.map((e): Entry => {
    const driverId = driverIds.get(e.driverId)!
    const old = entriesHere.find((o) => o.driverId === driverId)
    return { seasonId, driverId, driverNumber: e.driverNumber ?? old?.driverNumber ?? null, teamId: teamIds.get(e.teamId) }
  })
  const entries = compare('Who takes part', allEntries, (e) => entriesHere.find((o) => o.driverId === e.driverId), (e) => driverName(e.driverId), {
    driverNumber: ['number'], teamId: ['team', teamName],
  })

  const racesHere = data.races.filter((r) => r.seasonId === seasonId)
  const raceIds = match('race', app.races, racesHere, data.races, (r) => simplify(r.title))
  const allRaces = app.races.map((r): Race => {
    const id = raceIds.get(r.id)!
    const old = racesHere.find((o) => o.id === id)
    return {
      id,
      seasonId,
      title: r.title,
      roundNumber: r.roundNumber ?? old?.roundNumber ?? null,
      flagCode: r.flagCode ?? old?.flagCode ?? null,
      laps: r.laps ?? old?.laps ?? null,
      startTime: r.startTime ?? old?.startTime ?? null,
      scoringTableId: tableIds.get(r.scoringTableId),
      videoId: old?.videoId ?? null,
    }
  })
  const races = compare('Races', allRaces, byId(racesHere), (r) => r.title, {
    title: ['title'], roundNumber: ['round'], flagCode: ['flag'], laps: ['laps'], startTime: ['start', (t: string) => t.slice(0, 16)], scoringTableId: ['scoring table', nameOf(data.scoringTables, tables, name)],
  })

  const resultLines: string[] = []
  const results = allRaces.flatMap((race, index) => {
    const rows = app.results
      .filter((r) => r.raceId === app.races[index].id)
      .map((r): Result => ({ raceId: race.id, driverId: driverIds.get(r.driverId)!, position: r.position, status: r.status, fastestLap: r.fastestLap, teamId: teamIds.get(r.teamId) }))
      .sort((a, b) => a.position - b.position)
    const old = data.results.filter((r) => r.raceId === race.id).sort((a, b) => a.position - b.position)
    const text = (list: Result[]) => JSON.stringify(list.map((r) => [r.driverId, r.position, r.status, r.fastestLap, r.teamId]))
    if (rows.length === 0 || text(rows) === text(old)) return []

    const oldText = new Map(old.map((r) => [r.driverId, text([r])]))
    const different = rows.filter((r) => oldText.get(r.driverId) !== text([r])).length + old.filter((o) => !rows.some((r) => r.driverId === o.driverId)).length
    const winner = driverName(rows[0].driverId)
    resultLines.push(old.length === 0 ? `New: ${race.title}, ${count(rows.length, 'driver')}, won by ${winner}` : `${race.title}: corrected for ${count(different, 'driver')}`)
    return rows
  })
  if (resultLines.length > 0) changes.push({ title: 'Results', lines: resultLines })

  const keep = (title: string, lines: string[]) => lines.length > 0 && kept.push({ title, lines })
  if (isSeasonHere) {
    const entered = new Set(allEntries.map((e) => e.driverId))
    const sent = new Set(app.results.map((r) => raceIds.get(r.raceId)))
    keep('Races', raceIds.rest.map((r) => r.title))
    keep('Results', allRaces.filter((r) => !sent.has(r.id) && data.results.some((o) => o.raceId === r.id)).map((r) => r.title))
    const ordered = new Set(data.finalPositions.map((f) => f.raceId))
    keep('Final order of the stewards, who have to check it again', allRaces.filter((r) => ordered.has(r.id) && results.some((x) => x.raceId === r.id)).map((r) => r.title))
    keep('Teams', teamIds.rest.map(name))
    keep('Approved names', app.drivers.flatMap((d, i) => (simplify(d.name) === simplify(allDrivers[i].name) ? [] : `${allDrivers[i].name}, who is ${d.name} in the app`)))
    keep('Nationalities that drivers chose themselves', app.drivers.flatMap((d, i) => (d.flagCode === null || d.flagCode === allDrivers[i].flagCode ? [] : allDrivers[i].name)))
    keep('Who takes part', entriesHere.filter((e) => !entered.has(e.driverId)).map((e) => driverName(e.driverId)))
  }

  return {
    changes,
    kept,
    /** Null as long as this season isn't here yet. After saving it is. */
    seasonId: isSeasonHere || changes.length > 0 ? seasonId : null,
    writes: { seasons, scoringTables, newLogos, renamedLogos: changedLogos.filter(isLogoHere), teams, drivers, entries, races, results, links },
  }
}

const simplify = (text: string) => text.trim().toLowerCase()

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Zeros at the end make no difference. */
const trimPoints = (points: number[]) => points.slice(0, points.findLastIndex((p) => p !== 0) + 1)

const chunks = <T>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))

async function readAppSeason(body: Fields): Promise<AppSeason> {
  const list = <T>(name: string, label: string, max: number, read: (item: Fields) => T) => body.list(name, label, max).map((value) => read(new Fields(value)))
  const id = (item: Fields) => item.int('id', 'The id')

  const [title, shortName, droppedRaces, logoId] = readSeason(body.object('season', 'The season')) as [string, string | null, number, number | null]
  const season = { id: id(body.object('season', 'The season')), title, shortName, droppedRaces, logoId }

  const scoringTables = list('scoringTables', 'The list of scoring tables', 50, (item) => {
    const table = readScoringTable(item)
    return { id: id(item), name: table.name, fastestLapPoints: table.fastestLapPoints, points: JSON.parse(table.points) as number[] }
  })

  const logos = await Promise.all(
    list('logos', 'The list of logos', 60, async (item): Promise<AppLogo> => {
      const logo = readLogo(item)
      const base64 = item.optionalText('image', 'The picture', MAX_LOGO_BYTES * 2)
      if (base64 === null) return { id: id(item), ...logo, version: '', image: null }
      const image = decode(base64)
      if (image.length > MAX_LOGO_BYTES) throw new HttpError(413, `The logo of ${logo.name} is too large.`)
      if (!getImageType(image)) throw new HttpError(400, `The logo of ${logo.name} is not a PNG, WebP or JPEG image.`)
      return { id: id(item), ...logo, version: await getLogoVersion(image), image }
    }),
  )

  const teams = list('teams', 'The list of teams', 60, (item): Team => {
    const [name, color, flagCode, logoId] = readTeam(item) as [string, string | null, string | null, number | null]
    return { id: id(item), seasonId: season.id, name, color, flagCode, logoId }
  })

  const drivers = list('drivers', 'The list of drivers', 300, (item): Driver => {
    const [name, nickname, flagCode] = readDriver(item) as [string, string | null, string | null]
    return { id: id(item), name, nickname, flagCode }
  })

  const entries = list('entries', 'The list of who takes part', 300, (item): Entry => ({
    seasonId: season.id,
    driverId: item.int('driverId', 'The driver'),
    driverNumber: item.optionalInt('driverNumber', 'The number', 0, 9999),
    teamId: item.optionalInt('teamId', 'The team'),
  }))

  const results: Result[] = []
  const races = list('races', 'The list of races', 100, (item): Race => {
    const [raceTitle, roundNumber, flagCode, laps, startTime, scoringTableId] = readRace(item) as [string, number | null, string | null, number | null, string | null, number | null]
    const race = { id: id(item), seasonId: season.id, title: raceTitle, roundNumber, flagCode, laps, startTime, scoringTableId, videoId: null }
    try {
      results.push(...readResults(item).map((r) => ({ ...r, raceId: race.id })))
    } catch (error) {
      if (error instanceof HttpError) throw new HttpError(error.status, `${race.title}: ${error.message}`)
      throw error
    }
    return race
  })

  // Everything has to be there once, and may only refer to what is sent along.
  const unique = (label: string, keys: (string | number)[]) => {
    if (new Set(keys).size < keys.length) throw new HttpError(400, `There are two ${label} with the same name.`)
  }
  unique('teams', teams.map((t) => simplify(t.name)))
  unique('drivers', drivers.map((d) => simplify(d.name)))
  unique('races', races.map((r) => simplify(r.title)))
  unique('scoring tables', scoringTables.map((t) => simplify(t.name)))

  const has = (rows: { id: number }[], ids: (number | null)[]) => {
    const known = new Set(rows.map((r) => r.id))
    if (known.size < rows.length || ids.some((i) => i !== null && !known.has(i))) throw new HttpError(400, 'The season is not complete.')
  }
  has(drivers, [...entries, ...results].map((r) => r.driverId))
  has(teams, [...entries, ...results].map((r) => r.teamId))
  has(logos, [season.logoId, ...teams.map((t) => t.logoId)])
  has(scoringTables, races.map((r) => r.scoringTableId))
  has(races, [])
  if (new Set(entries.map((e) => e.driverId)).size < entries.length) throw new HttpError(400, 'A driver takes part twice.')

  return { season, scoringTables, logos, teams, drivers, entries, races, results }
}

function decode(base64: string) {
  try {
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  } catch {
    throw new HttpError(400, 'A picture is not valid.')
  }
}
