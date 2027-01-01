import { buildCalendar } from '../shared/calendar'
import { applyOrder, isOutdated, type OrderRow } from '../shared/finalOrder'
import type { LeagueData, Race, Result, ResultStatus, Season } from '../shared/league'
import { toLeagueTime } from '../shared/time'
import { getVideoId } from '../shared/video'
import { done, Fields, HttpError, json, readBody, type Context, type Env } from './http'
import { announce } from './messages'

/** Goes up when the shape of the data changes, so browsers don't hold on to the old one. */
const SHAPE = 6

export const MAX_LOGO_BYTES = 200_000

let cached: { version: number; data: LeagueData } | undefined

/** Everything at once. It is small, hardly changes, and makes every page of the site instant. */
export async function getLeague({ env, request }: Context) {
  const { version } = (await env.DB.prepare('SELECT version FROM data_version').first<{ version: number }>())!
  const headers = { ETag: `W/"${SHAPE}-${version}"`, 'Cache-Control': 'public, no-cache' }

  if (request.headers.get('If-None-Match') === headers.ETag) return new Response(null, { status: 304, headers })

  return json(await getLeagueData(env, version), { headers })
}

/** Shared by everyone who asks for the same version, so it may not be changed. */
export async function getLeagueData(env: Env, version: number) {
  if (cached?.version !== version) cached = { version, data: await loadLeague(env) }
  return cached.data
}

const RACES = 'SELECT id, season_id AS seasonId, title, round_number AS roundNumber, flag_code AS flagCode, laps, start_time AS startTime, scoring_table_id AS scoringTableId, video_id AS videoId FROM races'
const SEASONS = 'SELECT id, title, short_name AS shortName, dropped_races AS droppedRaces, logo_id AS logoId FROM seasons'

/** For calendar apps, which come back for changes by themselves. Without the races of long ago. */
export async function getCalendar({ env }: Context) {
  const since = toLeagueTime(new Date(Date.now() - 180 * 86_400_000))
  const [races, seasons] = await env.DB.batch([env.DB.prepare(`${RACES} WHERE start_time >= ? ORDER BY start_time`).bind(since), env.DB.prepare(SEASONS)])
  return toCalendar(buildCalendar(races.results as Race[], seasons.results as Season[], env.SITE_URL))
}

/** The same with all races of one season, and no others. */
export async function getSeasonCalendar(context: Context) {
  const { env } = context
  const season = await env.DB.prepare(`${SEASONS} WHERE id = ?`).bind(id(context)).first<Season>()
  if (!season) throw new HttpError(404, 'This season does not exist.')
  const { results } = await env.DB.prepare(`${RACES} WHERE season_id = ? ORDER BY start_time`).bind(season.id).all<Race>()
  return toCalendar(buildCalendar(results, [season], env.SITE_URL, `SSR ${season.title}`))
}

const toCalendar = (text: string) =>
  new Response(text, {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="ssr-races.ics"', 'Cache-Control': 'public, max-age=3600' },
  })

export const ORDER = 'driver_id AS driverId, place, is_disqualified AS isDisqualified, track_position AS trackPosition, track_status AS trackStatus'

export const readRows = (rows: any[]): OrderRow[] => rows.map((row) => ({ ...row, isDisqualified: row.isDisqualified === 1 }))

async function loadLeague(env: Env): Promise<LeagueData> {
  const [seasons, races, teams, drivers, entries, results, scoringTables, points, logos, site, reports, orders] = await env.DB.batch<any>([
    env.DB.prepare(SEASONS),
    env.DB.prepare(RACES),
    env.DB.prepare('SELECT id, season_id AS seasonId, name, color, flag_code AS flagCode, logo_id AS logoId FROM teams'),
    env.DB.prepare('SELECT id, name, nickname, flag_code AS flagCode FROM drivers ORDER BY name COLLATE NOCASE'),
    env.DB.prepare('SELECT season_id AS seasonId, driver_id AS driverId, driver_number AS driverNumber, team_id AS teamId FROM entries'),
    env.DB.prepare('SELECT race_id AS raceId, driver_id AS driverId, position, status, fastest_lap AS fastestLap, team_id AS teamId FROM results ORDER BY race_id, position'),
    env.DB.prepare('SELECT id, name, fastest_lap_points AS fastestLapPoints FROM scoring_tables ORDER BY id'),
    env.DB.prepare('SELECT scoring_table_id AS tableId, position, points FROM scoring_points'),
    env.DB.prepare('SELECT id, name, description, version FROM logos ORDER BY name COLLATE NOCASE, description'),
    env.DB.prepare('SELECT discord_url AS discordUrl, logo_id AS logoId FROM site_settings'),
    // Everyone gets to see this, so nothing about a draft but who is in it.
    env.DB.prepare(
      `SELECT r.id, r.race_id AS raceId, r.published_at IS NULL AS isDraft, json_group_array(json_object('driverId', d.driver_id, 'penalty', CASE WHEN r.published_at IS NOT NULL THEN d.penalty END)) AS drivers
       FROM reports r JOIN report_drivers d ON d.report_id = r.id GROUP BY r.id ORDER BY r.published_at, r.id`,
    ),
    env.DB.prepare(`SELECT race_id AS raceId, ${ORDER} FROM final_order`),
  ])

  for (const table of scoringTables.results) table.points = []
  const tables = new Map(scoringTables.results.map((t) => [t.id, t]))
  for (const p of points.results) tables.get(p.tableId).points[p.position - 1] = p.points
  for (const table of scoringTables.results) table.points = Array.from(table.points, (p) => p ?? 0)
  for (const result of results.results) result.fastestLap = result.fastestLap === 1

  const finalOrders = [...new Set(orders.results.map((o) => o.raceId as number))].map((raceId) => ({
    raceId,
    rows: readRows(orders.results.filter((o) => o.raceId === raceId)),
    track: results.results.filter((r) => r.raceId === raceId) as Result[],
  }))

  return {
    seasons: seasons.results,
    races: races.results,
    teams: teams.results,
    drivers: drivers.results,
    entries: entries.results,
    results: results.results,
    reports: reports.results.map((r) => ({ ...r, isDraft: r.isDraft === 1, drivers: JSON.parse(r.drivers) })),
    finalPositions: finalOrders.flatMap(({ raceId, rows, track }) => applyOrder(track, rows).map((place) => ({ raceId, ...place }))),
    ordersToCheck: finalOrders.filter(({ rows, track }) => isOutdated(track, rows)).map((o) => o.raceId),
    scoringTables: scoringTables.results,
    logos: logos.results,
    site: site.results[0],
  }
}

/** Saves everything or nothing, and tells browsers that there is something new. */
export async function save(env: Env, ...statements: D1PreparedStatement[]) {
  return saveOr(env, 'This refers to something that no longer exists.', ...statements)
}

/** Deletes one row, unless something else still needs it. */
async function remove(context: Context, table: string, whenUsed: string) {
  return changed(await saveOr(context.env, whenUsed, context.env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id(context))))
}

export async function saveOr(env: Env, whenRefused: string, ...statements: D1PreparedStatement[]) {
  try {
    const results = await env.DB.batch<{ id: number }>([...statements, env.DB.prepare('UPDATE data_version SET version = version + 1')])
    return results[0]
  } catch (error) {
    const message = String(error)
    if (message.includes('UNIQUE constraint failed: drivers.name')) throw new HttpError(409, 'There already is a driver with this name.')
    if (message.includes('UNIQUE constraint failed: entries')) throw new HttpError(409, 'This driver already takes part in this season.')
    if (message.includes('UNIQUE constraint failed: logos.version')) throw new HttpError(409, 'This logo is already there.')
    if (message.includes('UNIQUE constraint failed: data_version')) throw new HttpError(409, 'The website has changed in the meantime. Please look at the changes again.')
    if (message.includes('FOREIGN KEY constraint failed')) throw new HttpError(409, whenRefused)
    throw error
  }
}

export const created = (result: D1Result<{ id: number }>) => json({ id: result.results[0].id }, { status: 201 })

export function changed(result: D1Result) {
  if (result.meta.changes === 0) throw new HttpError(404, 'This no longer exists.')
  return done()
}

export const id = (context: Context, index = 0) => Number(context.params[index])

// Seasons

export function readSeason(body: Fields) {
  return [body.text('title', 'The title'), body.optionalText('shortName', 'The short name', 20), body.int('droppedRaces', 'The number of dropped races', 0, 50), body.optionalInt('logoId', 'The logo')]
}

export async function addSeason({ env, request }: Context) {
  const values = readSeason(await readBody(request))
  return created(await save(env, env.DB.prepare('INSERT INTO seasons (title, short_name, dropped_races, logo_id) VALUES (?, ?, ?, ?) RETURNING id').bind(...values)))
}

export async function editSeason(context: Context) {
  const values = readSeason(await readBody(context.request))
  return changed(await save(context.env, context.env.DB.prepare('UPDATE seasons SET title = ?, short_name = ?, dropped_races = ?, logo_id = ? WHERE id = ?').bind(...values, id(context))))
}

export async function deleteSeason(context: Context) {
  const { DB } = context.env
  const hasResults = await DB.prepare('SELECT 1 FROM results r JOIN races a ON a.id = r.race_id WHERE a.season_id = ? LIMIT 1').bind(id(context)).first()
  if (hasResults) throw new HttpError(409, 'This season has race results. Delete its races first if you are really sure.')

  await save(
    context.env,
    DB.prepare('DELETE FROM races WHERE season_id = ?').bind(id(context)),
    DB.prepare('DELETE FROM entries WHERE season_id = ?').bind(id(context)),
    DB.prepare('DELETE FROM teams WHERE season_id = ?').bind(id(context)),
    DB.prepare('DELETE FROM seasons WHERE id = ?').bind(id(context)),
  )
  return done()
}

// Races

const START_TIME = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/

export function readVideo(body: Fields) {
  const link = body.optionalText('video', 'The video', 300)
  if (link === null) return null
  const videoId = getVideoId(link)
  if (!videoId) throw new HttpError(400, 'This is not a link to a YouTube video.')
  return videoId
}

export function readRace(body: Fields) {
  return [
    body.text('title', 'The title'),
    body.optionalInt('roundNumber', 'The round', 0, 999),
    body.flag(),
    body.optionalInt('laps', 'The number of laps', 1, 9999),
    body.matching('startTime', 'The start time', START_TIME),
    body.optionalInt('scoringTableId', 'The scoring table'),
  ]
}

export async function addRace({ env, request }: Context) {
  const body = await readBody(request)
  return created(
    await save(
      env,
      env.DB.prepare('INSERT INTO races (title, round_number, flag_code, laps, start_time, scoring_table_id, video_id, season_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
        .bind(...readRace(body), readVideo(body), body.int('seasonId', 'The season')),
    ),
  )
}

export async function editRace(context: Context) {
  const body = await readBody(context.request)
  return changed(
    await save(
      context.env,
      context.env.DB.prepare('UPDATE races SET title = ?, round_number = ?, flag_code = ?, laps = ?, start_time = ?, scoring_table_id = ?, video_id = ? WHERE id = ?').bind(...readRace(body), readVideo(body), id(context)),
    ),
  )
}

/** Together with its results and reports. */
export async function deleteRace(context: Context) {
  return changed(await save(context.env, context.env.DB.prepare('DELETE FROM races WHERE id = ?').bind(id(context))))
}

export function readResults(body: Fields) {
  const results = body.list('results', 'The list of results', 200).map((value) => {
    const result = new Fields(value)
    return {
      driverId: result.int('driverId', 'The driver'),
      position: result.int('position', 'The position', 1, 999),
      status: result.oneOf<ResultStatus>('status', 'The status', ['finished', 'dnf']),
      fastestLap: result.bool('fastestLap'),
      teamId: result.optionalInt('teamId', 'The team'),
    }
  })

  if (new Set(results.map((r) => r.driverId)).size < results.length) throw new HttpError(400, 'A driver is in the results twice.')
  if (new Set(results.map((r) => r.position)).size < results.length) throw new HttpError(400, 'Two drivers have the same position.')
  if (results.filter((r) => r.fastestLap).length > 1) throw new HttpError(400, 'Only one driver can have the fastest lap.')
  return results
}

/** Replaces all results of a race. */
export async function setResults(context: Context) {
  const { DB } = context.env
  const race = await DB.prepare('SELECT season_id FROM races WHERE id = ?').bind(id(context)).first<{ season_id: number }>()
  if (!race) throw new HttpError(404, 'This race no longer exists.')

  const results = readResults(await readBody(context.request))

  const [entries, teams] = await DB.batch<{ id: number }>([
    DB.prepare('SELECT driver_id AS id FROM entries WHERE season_id = ?').bind(race.season_id),
    DB.prepare('SELECT id FROM teams WHERE season_id = ?').bind(race.season_id),
  ])
  const driverIds = new Set(entries.results.map((e) => e.id))
  const teamIds = new Set(teams.results.map((t) => t.id))
  if (results.some((r) => !driverIds.has(r.driverId))) throw new HttpError(400, 'A driver in the results does not take part in this season.')
  if (results.some((r) => r.teamId !== null && !teamIds.has(r.teamId))) throw new HttpError(400, 'A team in the results is not from this season.')

  await save(
    context.env,
    DB.prepare('DELETE FROM results WHERE race_id = ?').bind(id(context)),
    DB.prepare(
      `INSERT INTO results (race_id, driver_id, position, status, fastest_lap, team_id)
       SELECT ?1, value ->> 'driverId', value ->> 'position', value ->> 'status', value ->> 'fastestLap', value ->> 'teamId' FROM json_each(?2)`,
    ).bind(id(context), JSON.stringify(results)),
    ...announce(context, 'results'),
  )
  return done()
}

// Teams

export function readTeam(body: Fields) {
  return [body.text('name', 'The name'), body.matching('color', 'The colour', /^#[0-9a-f]{6}$/i), body.flag(), body.optionalInt('logoId', 'The logo')]
}

export async function addTeam({ env, request }: Context) {
  const body = await readBody(request)
  return created(
    await save(env, env.DB.prepare('INSERT INTO teams (name, color, flag_code, logo_id, season_id) VALUES (?, ?, ?, ?, ?) RETURNING id').bind(...readTeam(body), body.int('seasonId', 'The season'))),
  )
}

export async function editTeam(context: Context) {
  const values = readTeam(await readBody(context.request))
  return changed(await save(context.env, context.env.DB.prepare('UPDATE teams SET name = ?, color = ?, flag_code = ?, logo_id = ? WHERE id = ?').bind(...values, id(context))))
}

export const deleteTeam = (context: Context) => remove(context, 'teams', 'This team still has drivers or results in this season.')

// Drivers

export function readDriver(body: Fields) {
  return [body.text('name', 'The name'), body.optionalText('nickname', 'The nickname'), body.flag()]
}

export async function addDriver({ env, request }: Context) {
  const values = readDriver(await readBody(request))
  return created(await save(env, env.DB.prepare('INSERT INTO drivers (name, nickname, flag_code) VALUES (?, ?, ?) RETURNING id').bind(...values)))
}

export async function editDriver(context: Context) {
  const values = readDriver(await readBody(context.request))
  return changed(await save(context.env, context.env.DB.prepare('UPDATE drivers SET name = ?, nickname = ?, flag_code = ? WHERE id = ?').bind(...values, id(context))))
}

export const deleteDriver = (context: Context) => remove(context, 'drivers', 'This driver is still part of a season or a report, or is the profile of a member.')

// Who takes part in a season

export async function setEntry(context: Context) {
  const { DB } = context.env
  const body = await readBody(context.request)
  const [seasonId, driverId] = [id(context), id(context, 1)]
  const number = body.optionalInt('driverNumber', 'The number', 0, 9999)
  const teamId = body.optionalInt('teamId', 'The team')

  if (teamId !== null && !(await DB.prepare('SELECT 1 FROM teams WHERE id = ? AND season_id = ?').bind(teamId, seasonId).first())) {
    throw new HttpError(400, 'This team is not from this season.')
  }

  await save(
    context.env,
    DB.prepare(
      `INSERT INTO entries (season_id, driver_id, driver_number, team_id) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (season_id, driver_id) DO UPDATE SET driver_number = ?3, team_id = ?4`,
    ).bind(seasonId, driverId, number, teamId),
  )
  return done()
}

export async function deleteEntry(context: Context) {
  const { DB } = context.env
  const [seasonId, driverId] = [id(context), id(context, 1)]
  const hasResults = await DB.prepare('SELECT 1 FROM results r JOIN races a ON a.id = r.race_id WHERE a.season_id = ? AND r.driver_id = ? LIMIT 1').bind(seasonId, driverId).first()
  if (hasResults) throw new HttpError(409, 'This driver has results in this season, so they have to stay in it.')

  return changed(await save(context.env, DB.prepare('DELETE FROM entries WHERE season_id = ? AND driver_id = ?').bind(seasonId, driverId)))
}

// Scoring tables

export function readScoringTable(body: Fields) {
  const points = body.list('points', 'The list of points', 100)
  if (points.some((p) => typeof p !== 'number' || !Number.isInteger(p) || p < 0 || p > 10_000)) throw new HttpError(400, 'The list of points is not valid.')
  return { name: body.text('name', 'The name'), fastestLapPoints: body.int('fastestLapPoints', 'The points for the fastest lap', 0, 1000), points: JSON.stringify(points) }
}

export async function addScoringTable({ env, request }: Context) {
  const table = readScoringTable(await readBody(request))
  return created(
    await save(
      env,
      env.DB.prepare('INSERT INTO scoring_tables (name, fastest_lap_points) VALUES (?, ?) RETURNING id').bind(table.name, table.fastestLapPoints),
      env.DB.prepare('INSERT INTO scoring_points (scoring_table_id, position, points) SELECT (SELECT MAX(id) FROM scoring_tables), key + 1, value FROM json_each(?)').bind(table.points),
    ),
  )
}

export async function editScoringTable(context: Context) {
  const { DB } = context.env
  const table = readScoringTable(await readBody(context.request))
  return changed(
    await save(
      context.env,
      DB.prepare('UPDATE scoring_tables SET name = ?, fastest_lap_points = ? WHERE id = ?').bind(table.name, table.fastestLapPoints, id(context)),
      DB.prepare('DELETE FROM scoring_points WHERE scoring_table_id = ?').bind(id(context)),
      DB.prepare('INSERT INTO scoring_points (scoring_table_id, position, points) SELECT t.id, j.key + 1, j.value FROM scoring_tables t, json_each(?2) j WHERE t.id = ?1').bind(id(context), table.points),
    ),
  )
}

export const deleteScoringTable = (context: Context) => remove(context, 'scoring_tables', 'There are still races that use this table.')

// Logos

export async function getLogo({ env, params }: Context) {
  const logo = await env.DB.prepare('SELECT content_type, image FROM logos WHERE version = ?').bind(params[0]).first<{ content_type: string; image: number[] }>()
  if (!logo) throw new HttpError(404, 'This logo does not exist.')

  return new Response(new Uint8Array(logo.image), {
    headers: { 'Content-Type': logo.content_type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  })
}

export async function addLogo({ env, request, url }: Context) {
  const { name, description } = readLogo(new Fields(Object.fromEntries(url.searchParams)))

  const image = new Uint8Array(await request.arrayBuffer())
  if (image.length > MAX_LOGO_BYTES) throw new HttpError(413, 'This image is too large.')
  const contentType = getImageType(image)
  if (!contentType) throw new HttpError(400, 'This is not a PNG, WebP or JPEG image.')

  const version = await getLogoVersion(image)

  return created(
    await save(
      env,
      env.DB.prepare('INSERT INTO logos (name, description, version, content_type, image) VALUES (?, ?, ?, ?, ?) RETURNING id').bind(name, description, version, contentType, image),
    ),
  )
}

export async function editLogo(context: Context) {
  const { name, description } = readLogo(await readBody(context.request))
  return changed(await save(context.env, context.env.DB.prepare('UPDATE logos SET name = ?, description = ? WHERE id = ?').bind(name, description, id(context))))
}

/** Teams and seasons that use it continue without a logo, and the site with its own. */
export async function deleteLogo(context: Context) {
  return changed(await save(context.env, context.env.DB.prepare('DELETE FROM logos WHERE id = ?').bind(id(context))))
}

export const readLogo = (body: Fields) => ({ name: body.text('name', 'The name'), description: body.optionalText('description', 'The description', 200) })

export async function getLogoVersion(image: Uint8Array) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', image))
  return Array.from(digest.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** By its first bytes, as anyone can claim that something is an image. No SVG: that can contain scripts. */
export function getImageType(bytes: Uint8Array) {
  const start = String.fromCharCode(...bytes.slice(0, 12))
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (start.startsWith('RIFF') && start.endsWith('WEBP')) return 'image/webp'
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  return null
}

// The site itself

const INVITE = /^https:\/\/(discord\.gg|discord\.com\/invite)\/[\w-]{2,64}$/

export async function editSite({ env, request }: Context) {
  const body = await readBody(request)
  const link = body.text('discordUrl', 'The Discord link', 200).replace(/^(https?:\/\/)?(www\.)?/i, 'https://')
  if (!INVITE.test(link)) throw new HttpError(400, 'This is not an invitation of Discord. It looks like https://discord.gg/abc123.')
  return changed(await save(env, env.DB.prepare('UPDATE site_settings SET discord_url = ?, logo_id = ?').bind(link, body.optionalInt('logoId', 'The logo'))))
}
