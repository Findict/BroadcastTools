import { applyOrder, findOrderError, type Place } from '../shared/finalOrder'
import type { Report, ResultStatus } from '../shared/league'
import { done, Fields, HttpError, json, now, readBody, type Context, type Env } from './http'
import { changed, created, id, ORDER, readRows, readVideo, save } from './league'
import { announce, announceInvestigation } from './messages'

interface ReportRow {
  id: number
  raceId: number
  videoId: string | null
  description: string | null
  verdict: string | null
  publishedAt: number | null
  drivers: string
}

const REPORTS = `SELECT id, race_id AS raceId, video_id AS videoId, description, verdict, published_at AS publishedAt,
  (SELECT json_group_array(json_object('driverId', driver_id, 'penalty', penalty, 'dropped', dropped, 'isDisqualified', is_disqualified)) FROM report_drivers WHERE report_id = reports.id) AS drivers FROM reports`

const toReport = ({ drivers, ...row }: ReportRow): Report => ({
  ...row,
  drivers: (JSON.parse(drivers) as (Omit<Report['drivers'][number], 'isDisqualified'> & { isDisqualified: number })[]).map((d) => ({ ...d, isDisqualified: d.isDisqualified === 1 })),
})

/** The reports of a race for everyone, so without drafts. */
export async function listReports(context: Context) {
  const { results } = await context.env.DB.prepare(`${REPORTS} WHERE race_id = ? AND published_at IS NOT NULL ORDER BY published_at, id`).bind(id(context)).all<ReportRow>()
  return json(results.map(toReport))
}

async function findReport(env: Env, reportId: number): Promise<Report> {
  const row = await env.DB.prepare(`${REPORTS} WHERE id = ?`).bind(reportId).first<ReportRow>()
  if (!row) throw new HttpError(404, 'This report no longer exists.')
  return toReport(row)
}

export async function getReport(context: Context) {
  return json(await findReport(context.env, id(context)))
}

async function readDrivers(env: Env, raceId: number, body: Fields) {
  const drivers = body.list('drivers', 'The list of drivers', 100).map((value) => {
    const driver = new Fields(value)
    const isDisqualified = driver.bool('isDisqualified')
    return {
      driverId: driver.int('driverId', 'The driver'),
      penalty: driver.optionalText('penalty', 'The penalty', 32) ?? (isDisqualified ? 'Disqualified' : null),
      dropped: isDisqualified ? 0 : (driver.optionalInt('dropped', 'The number of dropped positions', 0, 99) ?? 0),
      isDisqualified,
    }
  })
  if (drivers.length === 0) throw new HttpError(400, 'Choose at least one driver.')
  if (new Set(drivers.map((d) => d.driverId)).size < drivers.length) throw new HttpError(400, 'A driver is in the report twice.')

  const { results } = await env.DB.prepare('SELECT e.driver_id AS id FROM entries e JOIN races r ON r.season_id = e.season_id WHERE r.id = ?').bind(raceId).all<{ id: number }>()
  const entered = new Set(results.map((e) => e.id))
  if (drivers.some((d) => !entered.has(d.driverId))) throw new HttpError(400, 'A driver in the report does not take part in this season.')
  return JSON.stringify(drivers)
}

const REPORT_DRIVERS = '(report_id, driver_id, penalty, dropped, is_disqualified)'
const DRIVER_VALUES = "value ->> 'driverId', value ->> 'penalty', value ->> 'dropped', value ->> 'isDisqualified'"

/** Starts as a draft, for which the drivers are enough. */
export async function addReport(context: Context) {
  const { DB } = context.env
  const raceId = id(context)
  if (!(await DB.prepare('SELECT 1 FROM races WHERE id = ?').bind(raceId).first())) throw new HttpError(404, 'This race no longer exists.')
  const drivers = await readDrivers(context.env, raceId, await readBody(context.request))
  return created(
    await save(
      context.env,
      DB.prepare('INSERT INTO reports (race_id, created_at) VALUES (?, ?) RETURNING id').bind(raceId, now()),
      DB.prepare(`INSERT INTO report_drivers ${REPORT_DRIVERS} SELECT (SELECT MAX(id) FROM reports), ${DRIVER_VALUES} FROM json_each(?)`).bind(drivers),
      ...announceInvestigation(context, readIds(drivers)),
    ),
  )
}

/** Of the JSON of readDrivers. */
const readIds = (drivers: string) => (JSON.parse(drivers) as { driverId: number }[]).map((d) => d.driverId)

const readPlaces = (body: Fields, name: string) =>
  body.list(name, 'The order of the race', 200).map((value): Place => {
    const place = new Fields(value)
    return { driverId: place.int('driverId', 'The driver'), isDisqualified: place.bool('isDisqualified') }
  })

const isSame = (a: Place[], b: Place[]) => a.length === b.length && a.every((p, i) => p.driverId === b[i].driverId && p.isDisqualified === b[i].isDisqualified)

/** What has to be done to give a race the order of the request. Nothing when it has no results yet. */
async function readOrder(env: Env, raceId: number, body: Fields): Promise<D1PreparedStatement[]> {
  const [results, rows] = await env.DB.batch([
    env.DB.prepare('SELECT driver_id AS driverId, position, status FROM results WHERE race_id = ? ORDER BY position').bind(raceId),
    env.DB.prepare(`SELECT ${ORDER} FROM final_order WHERE race_id = ?`).bind(raceId),
  ])
  const track = results.results as { driverId: number; position: number; status: ResultStatus }[]
  if (track.length === 0) return []

  // What the steward saw when making this order. Someone else can have changed it since then.
  const current = applyOrder(track, readRows(rows.results))
  const [order, seen] = [readPlaces(body, 'order'), readPlaces(body, 'seen')]
  if (!isSame(seen, current)) throw new HttpError(409, 'The order of this race changed in the meantime. Please look at it again.')
  const error = findOrderError(track, order)
  if (error) throw new HttpError(400, error)

  const remove = env.DB.prepare('DELETE FROM final_order WHERE race_id = ?').bind(raceId)
  if (isSame(order, track.map((r) => ({ driverId: r.driverId, isDisqualified: false })))) return [remove]
  return [
    remove,
    env.DB.prepare(
      `INSERT INTO final_order (race_id, driver_id, place, is_disqualified, track_position, track_status)
       SELECT r.race_id, r.driver_id, o.key + 1, o.value ->> 'isDisqualified', r.position, r.status FROM json_each(?2) o JOIN results r ON r.race_id = ?1 AND r.driver_id = o.value ->> 'driverId'`,
    ).bind(raceId, JSON.stringify(order)),
  ]
}

/** Changes the order of a race without a report, or tells that it is still right after a correction of the results. */
export async function setOrder(context: Context) {
  const raceId = id(context)
  if (!(await context.env.DB.prepare('SELECT 1 FROM races WHERE id = ?').bind(raceId).first())) throw new HttpError(404, 'This race no longer exists.')
  await save(context.env, ...(await readOrder(context.env, raceId, await readBody(context.request))))
  return done()
}

/** Changes everything about a report, and whether everyone can read it. When they could or can, the order of the race comes with it. */
export async function editReport(context: Context) {
  const { DB } = context.env
  const report = await findReport(context.env, id(context))
  const body = await readBody(context.request)
  const drivers = await readDrivers(context.env, report.raceId, body)
  const isPublished = body.bool('isPublished')
  const description = body.optionalText('description', 'The description', 5000)
  const verdict = body.optionalText('verdict', 'The verdict', 5000)
  if (isPublished && (description === null || verdict === null)) throw new HttpError(400, 'A report needs a description and a verdict before you can publish it.')

  const order = isPublished || report.publishedAt !== null ? await readOrder(context.env, report.raceId, body) : []

  // Those who were not in this investigation yet.
  const added = report.publishedAt === null && !isPublished ? readIds(drivers).filter((driverId) => !report.drivers.some((d) => d.driverId === driverId)) : []

  await save(
    context.env,
    DB.prepare('UPDATE reports SET video_id = ?, description = ?, verdict = ?, published_at = ? WHERE id = ?').bind(readVideo(body), description, verdict, isPublished ? (report.publishedAt ?? now()) : null, report.id),
    DB.prepare('DELETE FROM report_drivers WHERE report_id = ?').bind(report.id),
    DB.prepare(`INSERT INTO report_drivers ${REPORT_DRIVERS} SELECT ?1, ${DRIVER_VALUES} FROM json_each(?2)`).bind(report.id, drivers),
    ...order,
    ...announce(context, 'report'),
    ...announceInvestigation(context, added, report.id),
  )
  return done()
}

export async function deleteReport(context: Context) {
  const report = await findReport(context.env, id(context))
  if (report.publishedAt !== null) throw new HttpError(409, 'Everyone can read this report. Unpublish it first.')
  return changed(await save(context.env, context.env.DB.prepare('DELETE FROM reports WHERE id = ?').bind(report.id)))
}
