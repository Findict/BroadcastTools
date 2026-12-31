import { MAX_ARTICLE, MAX_TITLE, type Article, type ArticleSummary } from '../shared/articles'
import { getIntro } from '../shared/text'
import { done, HttpError, json, now, readBody, type Context, type Env } from './http'
import { created, getImageType, getLogoVersion, id } from './league'

/** The site makes pictures smaller before it sends them. */
export const MAX_PICTURE_BYTES = 1_000_000

type ArticleRow = Omit<Article, 'intro'>

const select = (text: string) => `SELECT a.id, a.title, ${text} AS text, a.season_id AS seasonId, a.race_id AS raceId, a.driver_id AS driverId, a.revision, a.published_at AS publishedAt,
  p.version AS pictureVersion, c.driver_id AS authorDriverId
  FROM articles a LEFT JOIN article_pictures p ON p.article_id = a.id LEFT JOIN claims c ON c.user_id = a.author_id AND c.status = 'confirmed'`

/** Enough of the text for the first words, whatever formatting is in it. */
const SUMMARY = select('substr(a.text, 1, 1500)')

function toSummary({ text, revision, ...row }: ArticleRow): ArticleSummary {
  return { ...row, intro: getIntro(text) }
}

/** What everyone can read, the newest first. */
export async function listArticles({ env }: Context) {
  const { results } = await env.DB.prepare(`${SUMMARY} WHERE a.published_at IS NOT NULL ORDER BY a.published_at DESC, a.id DESC`).all<ArticleRow>()
  return json(results.map(toSummary))
}

export async function listDrafts({ env }: Context) {
  const { results } = await env.DB.prepare(`${SUMMARY} WHERE a.published_at IS NULL ORDER BY a.id DESC`).all<ArticleRow>()
  return json(results.map(toSummary))
}

async function findArticle(env: Env, articleId: number, where = ''): Promise<Article> {
  const row = await env.DB.prepare(`${select('a.text')} WHERE a.id = ? ${where}`).bind(articleId).first<ArticleRow>()
  if (!row) throw new HttpError(404, 'This article does not exist.')
  return { ...row, intro: getIntro(row.text) }
}

export const getArticle = async (context: Context) => json(await findArticle(context.env, id(context), 'AND a.published_at IS NOT NULL'))

/** Also when it is a draft, so only for editors. */
export const getDraft = async (context: Context) => json(await findArticle(context.env, id(context)))

export async function addArticle({ env, request, user }: Context) {
  const title = (await readBody(request)).text('title', 'The title', MAX_TITLE)
  return created(await env.DB.prepare('INSERT INTO articles (title, author_id, created_at) VALUES (?, ?, ?) RETURNING id').bind(title, user!.id, now()).run<{ id: number }>())
}

export async function editArticle(context: Context) {
  const { env, request } = context
  const body = await readBody(request)
  const text = body.optionalText('text', 'The text', MAX_ARTICLE)
  const isPublished = body.bool('isPublished')
  if (isPublished && text === null) throw new HttpError(400, 'Write something before you publish it.')
  const about = [body.optionalInt('seasonId', 'The season'), body.optionalInt('raceId', 'The race'), body.optionalInt('driverId', 'The driver')]
  if (about.filter((x) => x !== null).length > 1) throw new HttpError(400, 'An article can only be about one thing.')

  let result: D1Result
  try {
    // The date stays the same when something is corrected later on.
    result = await env.DB.prepare(
      `UPDATE articles SET title = ?, text = ?, season_id = ?, race_id = ?, driver_id = ?, published_at = CASE WHEN ? THEN COALESCE(published_at, ?) END, revision = revision + 1 WHERE id = ? AND revision = ?`,
    ).bind(body.text('title', 'The title', MAX_TITLE), text ?? '', ...about, isPublished ? 1 : 0, now(), id(context), body.int('revision', 'The version')).run()
  } catch (error) {
    if (String(error).includes('FOREIGN KEY constraint failed')) throw new HttpError(409, 'What this article is about no longer exists.')
    throw error
  }
  if (result.meta.changes === 0) {
    await findArticle(env, id(context))
    throw new HttpError(409, 'Someone else changed this article in the meantime. Copy your text, and open the article again.')
  }
  return done()
}

export async function deleteArticle(context: Context) {
  const result = await context.env.DB.prepare('DELETE FROM articles WHERE id = ?').bind(id(context)).run()
  if (result.meta.changes === 0) throw new HttpError(404, 'This article does not exist.')
  return done()
}

export async function setPicture(context: Context) {
  const image = new Uint8Array(await context.request.arrayBuffer())
  if (image.length > MAX_PICTURE_BYTES) throw new HttpError(413, 'This picture is too large.')
  const contentType = getImageType(image)
  if (!contentType) throw new HttpError(400, 'This is not a PNG, WebP or JPEG image.')
  const { id: articleId } = await findArticle(context.env, id(context))
  const version = await getLogoVersion(image)
  await context.env.DB.prepare('INSERT OR REPLACE INTO article_pictures (article_id, version, content_type, image) VALUES (?, ?, ?, ?)').bind(articleId, version, contentType, image).run()
  return json({ version })
}

export async function deletePicture(context: Context) {
  await context.env.DB.prepare('DELETE FROM article_pictures WHERE article_id = ?').bind(id(context)).run()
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
