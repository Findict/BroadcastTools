import type { PreviewSlots } from '../shared/league'
import { MAX_PICTURE_BYTES } from './articles'
import { done, HttpError, json, type Context } from './http'
import { getImageType, id } from './league'

/** How many new articles, and how many new steward reports, can have a preview before the site is built again. */
export const SLOTS = 16

type Table = 'articles' | 'reports' | 'races'

/** When everyone may see it. */
const PUBLIC: Record<Table, string> = { articles: 't.published_at IS NOT NULL', reports: 't.published_at IS NOT NULL', races: 'EXISTS (SELECT 1 FROM results WHERE race_id = t.id)' }

/** For the build of the site: which pages it has to prepare. Those are the drafts, and the numbers that come next. */
export async function listSlots({ env }: Context) {
  const find = (table: 'articles' | 'reports') =>
    env.DB.prepare(
      `WITH RECURSIVE slots (id) AS (SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = '${table}'), 0) + 1 UNION ALL SELECT id + 1 FROM slots LIMIT ${SLOTS})
       SELECT id FROM ${table} WHERE published_at IS NULL UNION SELECT id FROM slots ORDER BY id`,
    )
  const [articles, reports] = (await env.DB.batch<{ id: number }>([find('articles'), find('reports')])).map(({ results }) => results.map((r) => r.id))
  return json({ articles, reports } satisfies PreviewSlots)
}

const setPreview = (table: Table, column: string, previews: string) => async (context: Context) => {
  const { DB } = context.env
  const image = new Uint8Array(await context.request.arrayBuffer())
  if (image.length > MAX_PICTURE_BYTES) throw new HttpError(413, 'This picture is too large.')
  if (getImageType(image) !== 'image/jpeg') throw new HttpError(400, 'This is not a JPEG image.')
  const { meta } = await DB.prepare(`INSERT OR REPLACE INTO ${previews} (${column}, image) SELECT id, ? FROM ${table} WHERE id = ?`).bind(image, id(context)).run()
  if (meta.changes === 0) throw new HttpError(404, 'This no longer exists.')
  return done()
}

const getPreview = (table: Table, column: string, previews: string) => async (context: Context) => {
  const { env } = context
  const preview = await env.DB.prepare(`SELECT p.image FROM ${previews} p JOIN ${table} t ON t.id = p.${column} WHERE t.id = ? AND ${PUBLIC[table]}`).bind(id(context)).first<{ image: number[] }>()
  // The picture of the site is better than none.
  if (!preview) return new Response(null, { status: 302, headers: { Location: `${env.SITE_URL}/previews/site.jpg` } })
  // Its address stays the same when something is corrected, so not for long.
  return new Response(new Uint8Array(preview.image), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' } })
}

export const setArticlePreview = setPreview('articles', 'article_id', 'article_previews')
export const getArticlePreview = getPreview('articles', 'article_id', 'article_previews')
export const setReportPreview = setPreview('reports', 'report_id', 'report_previews')
export const getReportPreview = getPreview('reports', 'report_id', 'report_previews')
export const setRacePreview = setPreview('races', 'race_id', 'race_previews')
export const getRacePreview = getPreview('races', 'race_id', 'race_previews')
