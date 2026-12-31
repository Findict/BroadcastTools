import type { Report } from '../shared/league'
import { done, Fields, HttpError, json, now, readBody, type Context, type Env } from './http'
import { changed, created, id, readVideo, save } from './league'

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
  (SELECT json_group_array(json_object('driverId', driver_id, 'penalty', penalty, 'dropped', dropped)) FROM report_drivers WHERE report_id = reports.id) AS drivers FROM reports`

const toReport = ({ drivers, ...row }: ReportRow): Report => ({ ...row, drivers: JSON.parse(drivers) })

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
    return { driverId: driver.int('driverId', 'The driver'), penalty: driver.optionalText('penalty', 'The penalty', 32), dropped: driver.optionalInt('dropped', 'The number of dropped positions', 0, 99) ?? 0 }
  })
  if (drivers.length === 0) throw new HttpError(400, 'Choose at least one driver.')
  if (new Set(drivers.map((d) => d.driverId)).size < drivers.length) throw new HttpError(400, 'A driver is in the report twice.')

  const { results } = await env.DB.prepare('SELECT e.driver_id AS id FROM entries e JOIN races r ON r.season_id = e.season_id WHERE r.id = ?').bind(raceId).all<{ id: number }>()
  const entered = new Set(results.map((e) => e.id))
  if (drivers.some((d) => !entered.has(d.driverId))) throw new HttpError(400, 'A driver in the report does not take part in this season.')
  return JSON.stringify(drivers)
}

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
      DB.prepare(`INSERT INTO report_drivers (report_id, driver_id, penalty, dropped) SELECT (SELECT MAX(id) FROM reports), value ->> 'driverId', value ->> 'penalty', value ->> 'dropped' FROM json_each(?)`).bind(drivers),
    ),
  )
}

/** Changes everything about a report, and whether everyone can read it. */
export async function editReport(context: Context) {
  const { DB } = context.env
  const report = await findReport(context.env, id(context))
  const body = await readBody(context.request)
  const drivers = await readDrivers(context.env, report.raceId, body)
  const isPublished = body.bool('isPublished')
  const description = body.optionalText('description', 'The description', 5000)
  const verdict = body.optionalText('verdict', 'The verdict', 5000)
  if (isPublished && (description === null || verdict === null)) throw new HttpError(400, 'A report needs a description and a verdict before you can publish it.')

  await save(
    context.env,
    DB.prepare('UPDATE reports SET video_id = ?, description = ?, verdict = ?, published_at = ? WHERE id = ?').bind(readVideo(body), description, verdict, isPublished ? (report.publishedAt ?? now()) : null, report.id),
    DB.prepare('DELETE FROM report_drivers WHERE report_id = ?').bind(report.id),
    DB.prepare(`INSERT INTO report_drivers (report_id, driver_id, penalty, dropped) SELECT ?1, value ->> 'driverId', value ->> 'penalty', value ->> 'dropped' FROM json_each(?2)`).bind(report.id, drivers),
  )
  return done()
}

export async function deleteReport(context: Context) {
  const report = await findReport(context.env, id(context))
  if (report.publishedAt !== null) throw new HttpError(409, 'Everyone can read this report. Unpublish it first.')
  return changed(await save(context.env, context.env.DB.prepare('DELETE FROM reports WHERE id = ?').bind(report.id)))
}
