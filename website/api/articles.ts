import { MAX_ARTICLE, MAX_SUBJECTS, MAX_TITLE, subjectTypes, type Article, type ArticleSummary, type Draft, type Subject } from '../shared/articles'
import { getIntro } from '../shared/text'
import { done, Fields, HttpError, json, now, readBody, type Context, type Env } from './http'
import { created, getImageType, getLogoVersion, id } from './league'
import { announce, willBePosted } from './messages'

/** The site makes pictures smaller before it sends them. */
export const MAX_PICTURE_BYTES = 1_000_000

/** "about" is a list as JSON. */
type Row<T> = Omit<T, 'about' | 'isByDriver' | 'editorDriverIds'> & { about: string; isByDriver: number }

const SUMMARY = `a.id, a.title, a.intro, a.published_at AS publishedAt, a.picture_version AS pictureVersion, c.driver_id AS authorDriverId,
  EXISTS (SELECT 1 FROM article_reviews WHERE article_id = a.id) AS isByDriver,
  (SELECT json_group_array(json_object(
      'type', CASE WHEN s.season_id IS NOT NULL THEN 'season' WHEN s.race_id IS NOT NULL THEN 'race' WHEN s.driver_id IS NOT NULL THEN 'driver' ELSE 'report' END,
      'id', COALESCE(s.season_id, s.race_id, s.driver_id, s.report_id)))
    FROM article_subjects s WHERE s.article_id = a.id) AS about`
const FROM = `FROM articles a LEFT JOIN claims c ON c.user_id = a.author_id AND c.status = 'confirmed'`

const toArticle = <T extends ArticleSummary>(row: Row<T>) => ({ ...row, about: JSON.parse(row.about) as Subject[], isByDriver: row.isByDriver === 1 })

/** What everyone can read, the newest first. */
export async function listArticles({ env }: Context) {
  const { results } = await env.DB.prepare(`SELECT ${SUMMARY} ${FROM} WHERE a.published_at IS NOT NULL ORDER BY a.published_at DESC, a.id DESC`).all<Row<ArticleSummary>>()
  return json(results.map(toArticle))
}

/** Only those of editors. See reviews.ts for what drivers write. */
export async function listDrafts({ env }: Context) {
  const { results } = await env.DB.prepare(`SELECT ${SUMMARY} ${FROM} WHERE a.published_at IS NULL AND NOT isByDriver ORDER BY a.id DESC`).all<Row<ArticleSummary>>()
  return json(results.map(toArticle))
}

async function findArticle(env: Env, articleId: number, where = ''): Promise<Article> {
  const row = await env.DB.prepare(
    `SELECT ${SUMMARY}, a.text, a.revision, (SELECT json_group_array(e.driver_id) FROM article_credits x JOIN claims e ON e.user_id = x.user_id AND e.status = 'confirmed' WHERE x.article_id = a.id) AS editorDriverIds ${FROM} WHERE a.id = ? ${where}`,
  ).bind(articleId).first<Row<Article> & { editorDriverIds: string }>()
  if (!row) throw new HttpError(404, 'This article does not exist.')
  return { ...toArticle<Article>(row), editorDriverIds: JSON.parse(row.editorDriverIds) as number[] }
}

/** Articles by drivers only change when both sides agree, so not here. */
async function findOwnArticle(env: Env, articleId: number) {
  const article = await findArticle(env, articleId)
  if (article.isByDriver) throw new HttpError(409, 'This article is by a driver. Open it under "Articles by drivers".')
  return article
}

export const getArticle = async (context: Context) => json(await findArticle(context.env, id(context), 'AND a.published_at IS NOT NULL'))

/** Also when it is a draft, so only for editors. */
export async function getDraft(context: Context) {
  const { env } = context
  const article = await findOwnArticle(env, id(context))
  return json({ ...article, willBePosted: await willBePosted(env, article.id) } satisfies Draft)
}

export async function addArticle({ env, request, user }: Context) {
  const title = (await readBody(request)).text('title', 'The title', MAX_TITLE)
  return created(await env.DB.prepare('INSERT INTO articles (title, author_id, created_at) VALUES (?, ?, ?) RETURNING id').bind(title, user!.id, now()).run<{ id: number }>())
}

export const readAbout = (body: Fields): Subject[] =>
  body.list('about', 'What this article is about', MAX_SUBJECTS).map((x) => {
    const subject = new Fields(x)
    return { type: subject.oneOf('type', 'What this article is about', subjectTypes), id: subject.int('id', 'What this article is about') }
  })

const TABLES: Record<Subject['type'], string> = { season: 'seasons', race: 'races', driver: 'drivers', report: 'reports' }

/** Whether "j.value", a subject as JSON, still exists. */
export const IS_THERE = `CASE j.value ->> 'type' ${subjectTypes.map((type) => `WHEN '${type}' THEN EXISTS (SELECT 1 FROM ${TABLES[type]} WHERE id = j.value ->> 'id')`).join(' ')} END`

/** @param isLenient Leaves out what no longer exists, instead of refusing everything. */
export function insertSubjects(env: Env, articleId: number, about: Subject[], isLenient = false) {
  return env.DB.prepare(
    `INSERT INTO article_subjects (article_id, ${subjectTypes.map((type) => `${type}_id`).join(', ')})
     SELECT DISTINCT ?, ${subjectTypes.map((type) => `CASE WHEN j.value ->> 'type' = '${type}' THEN j.value ->> 'id' END`).join(', ')}
     FROM json_each(?) j ${isLenient ? `WHERE ${IS_THERE}` : ''}`,
  ).bind(articleId, JSON.stringify(about))
}

export async function editArticle(context: Context) {
  const { env, request } = context
  const body = await readBody(request)
  const text = body.optionalText('text', 'The text', MAX_ARTICLE)
  const isPublished = body.bool('isPublished')
  if (isPublished && text === null) throw new HttpError(400, 'Write something before you publish it.')
  const about = readAbout(body)
  const isSame = [id(context), body.int('revision', 'The version')]
  const title = body.text('title', 'The title', MAX_TITLE)
  await findOwnArticle(env, id(context))

  let result: D1Result
  try {
    // All or nothing. The article itself comes last, as its new revision would stop the others.
    const results = await env.DB.batch([
      env.DB.prepare('DELETE FROM article_subjects WHERE article_id = (SELECT id FROM articles WHERE id = ? AND revision = ?)').bind(...isSame),
      env.DB.prepare(
        `INSERT INTO article_subjects (article_id, ${subjectTypes.map((type) => `${type}_id`).join(', ')})
        SELECT DISTINCT a.id, ${subjectTypes.map((type) => `CASE WHEN j.value ->> 'type' = '${type}' THEN j.value ->> 'id' END`).join(', ')}
        FROM articles a, json_each(?) j WHERE a.id = ? AND a.revision = ?`,
      ).bind(JSON.stringify(about), ...isSame),
      // The date stays the same when something is corrected later on.
      env.DB.prepare('UPDATE articles SET title = ?, text = ?, intro = ?, published_at = CASE WHEN ? THEN COALESCE(published_at, ?) END, revision = revision + 1 WHERE id = ? AND revision = ?')
        .bind(title, text ?? '', getIntro(text ?? ''), isPublished ? 1 : 0, now(), ...isSame),
      ...announce(context, 'article'),
    ])
    result = results[2]
  } catch (error) {
    if (String(error).includes('FOREIGN KEY constraint failed')) throw new HttpError(409, 'Something that this article is about no longer exists. Remove it from the list and try again.')
    throw error
  }
  if (result.meta.changes === 0) {
    await findArticle(env, id(context))
    throw new HttpError(409, 'Someone else changed this article in the meantime. Copy your text, and open the article again.')
  }
  return done()
}

export async function deleteArticle(context: Context) {
  await findOwnArticle(context.env, id(context))
  await context.env.DB.prepare('DELETE FROM articles WHERE id = ?').bind(id(context)).run()
  return done()
}

export async function readNewPicture(request: Request) {
  const image = new Uint8Array(await request.arrayBuffer())
  if (image.length > MAX_PICTURE_BYTES) throw new HttpError(413, 'This picture is too large.')
  const contentType = getImageType(image)
  if (!contentType) throw new HttpError(400, 'This is not a PNG, WebP or JPEG image.')
  return { version: await getLogoVersion(image), contentType, image }
}

export async function setPicture(context: Context) {
  const { DB } = context.env
  const { version, contentType, image } = await readNewPicture(context.request)
  const { id: articleId } = await findOwnArticle(context.env, id(context))
  await DB.batch([
    DB.prepare('DELETE FROM article_pictures WHERE article_id = ?').bind(articleId),
    DB.prepare('INSERT INTO article_pictures (article_id, version, content_type, image) VALUES (?, ?, ?, ?)').bind(articleId, version, contentType, image),
    DB.prepare('UPDATE articles SET picture_version = ? WHERE id = ?').bind(version, articleId),
  ])
  return json({ version })
}

export async function deletePicture(context: Context) {
  const { DB } = context.env
  const { id: articleId } = await findOwnArticle(context.env, id(context))
  await DB.batch([DB.prepare('DELETE FROM article_pictures WHERE article_id = ?').bind(articleId), DB.prepare('UPDATE articles SET picture_version = NULL WHERE id = ?').bind(articleId)])
  return done()
}

/** Also of a draft, as an image on a page can't tell who is looking. Its address can't be guessed. */
export async function getPicture({ env, params }: Context) {
  const picture = await env.DB.prepare('SELECT content_type, image FROM article_pictures WHERE version = ?').bind(params[0]).first<{ content_type: string; image: number[] }>()
  if (!picture) throw new HttpError(404, 'This picture does not exist.')
  return new Response(new Uint8Array(picture.image), {
    headers: { 'Content-Type': picture.content_type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  })
}
