import { MAX_ARTICLE, MAX_TITLE, type Subject } from '../shared/articles'
import { isAllowed } from '../shared/league'
import { MAX_NOTE, type ArticleContent, type Review, type ReviewStatus, type ReviewSummary, type Step, type StepAction } from '../shared/reviews'
import type { Posting } from '../shared/stories'
import { getIntro } from '../shared/text'
import { insertSubjects, IS_THERE, readAbout, readNewPicture } from './articles'
import { done, HttpError, json, now, readBody, type Context, type Env, type Fields } from './http'
import { created, id } from './league'
import { announce, sendNow, willBePosted } from './messages'

/*
 * Articles by drivers. They go back and forth between the driver and an editor, until one of them agrees with what the other made:
 * publishing always publishes the version of the other side, without any change.
 * See the migration for who can change an article when.
 * Editors are trusted, so their own articles need none of this. Those are in articles.ts.
 */

/** As on the site when they are a driver, or else as in Discord. */
const NAME = (user: string) => `COALESCE((SELECT d.name FROM claims c JOIN drivers d ON d.id = c.driver_id WHERE c.user_id = ${user}.id AND c.status = 'confirmed'), ${user}.display_name, ${user}.username)`

interface Row {
  id: number
  title: string
  text: string
  pictureVersion: string | null
  revision: number
  about: string
  credits: string
  status: ReviewStatus
  authorId: number | null
  author: string
  authorDriverId: number | null
  editorId: number | null
  editor: string | null
}

interface State extends Omit<Row, 'about' | 'credits'>, ArticleContent {
  latest: ArticleContent | null
  previous: ArticleContent | null
  steps: Step[]
}

const toKey = ({ type, id }: Subject) => `${type} ${id}`

async function load(env: Env, articleId: number): Promise<State> {
  const [articles, steps] = await env.DB.batch([
    env.DB.prepare(
      `SELECT a.id, a.title, a.text, a.picture_version AS pictureVersion, a.revision, r.status, a.author_id AS authorId, ${NAME('u')} AS author,
         (SELECT driver_id FROM claims WHERE user_id = a.author_id AND status = 'confirmed') AS authorDriverId, r.editor_id AS editorId, ${NAME('e')} AS editor,
         (SELECT json_group_array(json_object('type', CASE WHEN s.season_id IS NOT NULL THEN 'season' WHEN s.race_id IS NOT NULL THEN 'race' WHEN s.driver_id IS NOT NULL THEN 'driver' ELSE 'report' END,
            'id', COALESCE(s.season_id, s.race_id, s.driver_id, s.report_id))) FROM article_subjects s WHERE s.article_id = a.id) AS about,
         (SELECT json_group_array(user_id) FROM article_credits WHERE article_id = a.id) AS credits
       FROM articles a JOIN article_reviews r ON r.article_id = a.id LEFT JOIN users u ON u.id = a.author_id LEFT JOIN users e ON e.id = r.editor_id WHERE a.id = ?`,
    ).bind(articleId),
    env.DB.prepare(
      `SELECT s.id, s.user_id AS userId, ${NAME('u')} AS name, s.action, s.note, s.created_at AS at,
         CASE WHEN s.id IN (SELECT id FROM article_steps WHERE article_id = ?1 AND content IS NOT NULL ORDER BY id DESC LIMIT 2) THEN s.content END AS content
       FROM article_steps s LEFT JOIN users u ON u.id = s.user_id WHERE s.article_id = ?1 ORDER BY s.id`,
    ).bind(articleId),
  ])
  const row = articles.results[0] as Row | undefined
  if (!row) throw new HttpError(404, 'This article does not exist.')

  const rows = steps.results as (Step & { content: string | null })[]
  const versions = rows.flatMap((s) => (s.content === null ? [] : [JSON.parse(s.content) as ArticleContent])).reverse()
  // What was deleted since then is no difference that someone made.
  const { results: there } = await env.DB.prepare(`SELECT j.value AS subject FROM json_each(?) j WHERE ${IS_THERE}`).bind(JSON.stringify(versions.flatMap((v) => v.about))).all<{ subject: string }>()
  const keys = new Set(there.map(({ subject }) => toKey(JSON.parse(subject) as Subject)))
  const [latest = null, previous = null] = versions.map((v) => ({ ...v, about: v.about.filter((s) => keys.has(toKey(s))) }))
  return { ...row, about: JSON.parse(row.about), credits: JSON.parse(row.credits), latest, previous, steps: rows.map(({ content: _, ...step }) => step) }
}

const pickContent = ({ title, text, about, pictureVersion, credits }: ArticleContent): ArticleContent => ({ title, text, about, pictureVersion, credits })

interface Next {
  status: ReviewStatus
  editorId?: number | null
  /** What to write down about it. */
  action?: StepAction
  note?: string | null
}

/** Deletes the pictures that are in no version. */
const cleanPictures = (env: Env, articleId: number) =>
  env.DB.prepare(
    `DELETE FROM article_pictures WHERE article_id = ?1 AND version IS NOT (SELECT picture_version FROM articles WHERE id = ?1)
       AND version NOT IN (SELECT content ->> 'pictureVersion' FROM article_steps WHERE article_id = ?1 AND content ->> 'pictureVersion' IS NOT NULL)`,
  ).bind(articleId)

/** Saves everything at once, or nothing when someone else was first. */
async function write(context: Context, state: State, content: ArticleContent, { status, editorId = state.editorId, action, note = null }: Next) {
  const { DB } = context.env
  const articleId = state.id
  const isPublished = status === 'published'
  const isHandover = action === 'submitted' || action === 'returned'
  const about = content.about.filter((s, i, all) => all.findIndex((x) => x.type === s.type && x.id === s.id) === i)
  try {
    await DB.batch([
      // Fails when it was changed since it was read, as there already is a row for this article.
      DB.prepare("INSERT INTO article_reviews (article_id, status, changed_at) SELECT r.article_id, 'draft', 0 FROM article_reviews r JOIN articles a ON a.id = r.article_id WHERE a.id = ? AND a.revision <> ?").bind(articleId, state.revision),
      // An article that was taken offline for a correction keeps its date.
      DB.prepare(
        `UPDATE articles SET title = ?, text = ?, intro = ?, picture_version = ?, revision = revision + 1,
           published_at = ${isPublished ? "COALESCE((SELECT MIN(created_at) FROM article_steps WHERE article_id = articles.id AND action = 'published'), unixepoch())" : 'NULL'} WHERE id = ?`,
      ).bind(content.title, content.text, getIntro(content.text), content.pictureVersion, articleId),
      DB.prepare('DELETE FROM article_subjects WHERE article_id = ?').bind(articleId),
      // Without what was deleted since an older version was made.
      insertSubjects(context.env, articleId, about, true),
      DB.prepare('DELETE FROM article_credits WHERE article_id = ?').bind(articleId),
      DB.prepare('INSERT INTO article_credits (article_id, user_id) SELECT ?, id FROM users WHERE id IN (SELECT value FROM json_each(?))').bind(articleId, JSON.stringify(content.credits)),
      DB.prepare('UPDATE article_reviews SET status = ?, editor_id = ?, changed_at = ? WHERE article_id = ?').bind(status, editorId, now(), articleId),
      ...(action
        ? [
            DB.prepare('INSERT INTO article_steps (article_id, user_id, action, note, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
              .bind(articleId, context.user!.id, action, note, isHandover ? JSON.stringify({ ...pickContent(content), about }) : null, now()),
          ]
        : []),
      cleanPictures(context.env, articleId),
      ...(isPublished ? announce(context, 'article') : []),
    ])
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed: article_reviews')) throw new HttpError(409, CHANGED)
    throw error
  }
}

const CHANGED = 'This article was changed in the meantime. Copy your text, and open the article again.'

function checkRevision(state: State, body: Fields) {
  if (body.int('revision', 'The version') !== state.revision) throw new HttpError(409, CHANGED)
}

/** What someone typed. The credits are decided by the side that it comes from. */
async function readContent(env: Env, state: State, body: Fields, needsText: boolean, credits: number[]): Promise<ArticleContent> {
  const text = body.optionalText('text', 'The text', MAX_ARTICLE)
  if (needsText && text === null) throw new HttpError(400, 'Write something first.')
  const pictureVersion = body.matching('pictureVersion', 'The picture', /^\w{1,64}$/)
  if (pictureVersion !== null && !(await env.DB.prepare('SELECT 1 FROM article_pictures WHERE article_id = ? AND version = ?').bind(state.id, pictureVersion).first())) {
    throw new HttpError(409, 'The picture is no longer there. Please choose it again.')
  }
  return { title: body.text('title', 'The title', MAX_TITLE), text: text ?? '', about: readAbout(body), pictureVersion, credits }
}

/** Whether there is anything to agree about. The order of a list means nothing. */
function isSame(a: ArticleContent, b: ArticleContent) {
  const key = (c: ArticleContent) => JSON.stringify([c.title, c.text, c.about.map(toKey).sort(), c.pictureVersion, c.credits.toSorted((x, y) => x - y)])
  return key(a) === key(b)
}

async function toReview({ env, user }: Context, state: State, isMine: boolean): Promise<Review> {
  const canBeCredited = (await env.DB.prepare("SELECT 1 FROM claims WHERE user_id = ? AND status = 'confirmed'").bind(user!.id).first()) !== null
  // What the other side is still working on is not finished, so that stays with them.
  const content = isMine || !state.latest || state.status === 'published' ? state : state.latest
  return { ...state, ...pickContent(content), isMine, canBeCredited, willBePosted: state.status !== 'published' && (await willBePosted(env, state.id)) }
}

const list = async ({ env }: Context, where: string, ...values: number[]) =>
  json(
    (
      await env.DB.prepare(
        `SELECT a.id, a.title, COALESCE(r.status, CASE WHEN a.published_at IS NULL THEN 'draft' ELSE 'published' END) AS status, ${NAME('u')} AS author, ${NAME('e')} AS editor, r.editor_id AS editorId, COALESCE(r.changed_at, a.published_at, a.created_at) AS changedAt, r.article_id IS NOT NULL AS needsReview,
           (SELECT action FROM article_steps WHERE article_id = a.id ORDER BY id DESC LIMIT 1) AS lastAction
         FROM articles a LEFT JOIN article_reviews r ON r.article_id = a.id LEFT JOIN users u ON u.id = a.author_id LEFT JOIN users e ON e.id = r.editor_id WHERE ${where} ORDER BY changedAt DESC, a.id DESC`,
      )
        .bind(...values)
        .all<Omit<ReviewSummary, 'needsReview'> & { needsReview: number }>()
    ).results.map((r): ReviewSummary => ({ ...r, needsReview: r.needsReview === 1 })),
  )

/** Puts a picture with an article, which only shows once the article is saved with it. */
async function addPicture(context: Context, state: State) {
  const { version, contentType, image } = await readNewPicture(context.request)
  const { DB } = context.env
  await DB.batch([
    cleanPictures(context.env, state.id),
    DB.prepare('INSERT OR IGNORE INTO article_pictures (article_id, version, content_type, image) VALUES (?, ?, ?, ?)').bind(state.id, version, contentType, image),
  ])
  return json({ version })
}

// The driver

/** Drivers who are banned from posting can only look, and take back what they wrote. */
async function needWriter({ env, user }: Context) {
  const writer = await env.DB.prepare("SELECT u.posting, c.driver_id AS driverId FROM users u LEFT JOIN claims c ON c.user_id = u.id AND c.status = 'confirmed' WHERE u.id = ?").bind(user!.id).first<{ posting: Posting; driverId: number | null }>()
  if (!writer?.driverId) throw new HttpError(403, 'You can write articles once an admin has confirmed your driver profile.')
  if (writer.posting === 'blocked') throw new HttpError(403, 'You are not allowed to write articles.')
}

async function loadOwn(context: Context) {
  const state = await load(context.env, id(context))
  if (state.authorId !== context.user!.id) throw new HttpError(404, 'This article does not exist.')
  return state
}

const isWithDriver = ({ status }: State) => status === 'draft' || status === 'returned'

function needDriver(state: State) {
  if (!isWithDriver(state)) throw new HttpError(409, 'This article is with the editors right now.')
}

/** For an editor, also those that need no review. */
export const listOwn = (context: Context) => list(context, 'a.author_id = ? AND (r.article_id IS NOT NULL OR ?)', context.user!.id, Number(isAllowed(context.user!.roles, 'writing')))

export async function getOwn(context: Context) {
  const state = await loadOwn(context)
  return json(await toReview(context, state, isWithDriver(state)))
}

export async function addOwn(context: Context) {
  await needWriter(context)
  const { env, user } = context
  const title = (await readBody(context.request)).text('title', 'The title', MAX_TITLE)
  const [result] = await env.DB.batch<{ id: number }>([
    env.DB.prepare('INSERT INTO articles (title, author_id, created_at) VALUES (?, ?, ?) RETURNING id').bind(title, user!.id, now()),
    env.DB.prepare("INSERT INTO article_reviews (article_id, status, changed_at) VALUES (last_insert_rowid(), 'draft', ?)").bind(now()),
  ])
  return created(result)
}

/** Saves what the driver typed, and gives it to the editors when it is ready. */
export async function editOwn(context: Context) {
  await needWriter(context)
  const body = await readBody(context.request)
  const state = await loadOwn(context)
  checkRevision(state, body)
  needDriver(state)
  const isReady = body.bool('isReady')
  const note = body.optionalText('note', 'The message', MAX_NOTE)
  // A driver can remove a credit, but not make one up.
  const wanted = body.list('credits', 'The list of editors', 50)
  const content = await readContent(context.env, state, body, isReady, (state.latest?.credits ?? []).filter((user) => wanted.includes(user)))
  if (isReady && state.status === 'returned' && note === null && isSame(content, state.latest!)) throw new HttpError(409, 'Nothing was changed. Accept this version, or write what you would like to see changed.')
  // Any editor can go on with it, not only the one who had it before.
  await write(context, state, content, isReady ? { status: 'submitted', editorId: null, action: 'submitted', note } : { status: state.status })
  return done()
}

export async function actOnOwn(context: Context) {
  const body = await readBody(context.request)
  const state = await loadOwn(context)
  checkRevision(state, body)
  const action = context.params[1]
  if (action === 'accept') {
    await needWriter(context)
    if (state.status !== 'returned') throw new HttpError(409, 'There is no version of an editor to accept.')
    await write(context, state, state.latest!, { status: 'published', action: 'published' })
    // An editor sends these from the browser, but a driver may not do that. The picture is there, as the editor made that with this version.
    await sendNow(context.env, 'article', state.id)
  } else if (action === 'cancel') {
    if (state.status === 'draft') throw new HttpError(409, 'This article already is a draft.')
    if (state.status === 'claimed') throw new HttpError(409, 'An editor is working on it. You can cancel it as soon as it is back with you.')
    await write(context, state, state, { status: 'draft', editorId: null, action: 'cancelled' })
  } else if (action === 'convert') {
    await skipReview(context, state)
  } else {
    throw new HttpError(404, 'This does not exist.')
  }
  return done()
}

/** Turns it into an article of an editor, for a driver who became one after writing it. */
async function skipReview({ env, user }: Context, state: State) {
  if (!isAllowed(user!.roles, 'writing')) throw new HttpError(403, 'Only editors can publish without a review.')
  const [{ meta }] = await env.DB.batch([
    env.DB.prepare("DELETE FROM article_reviews WHERE article_id = ? AND status <> 'claimed'").bind(state.id),
    env.DB.prepare('DELETE FROM article_steps WHERE article_id = ?1 AND NOT EXISTS (SELECT 1 FROM article_reviews WHERE article_id = ?1)').bind(state.id),
  ])
  if (meta.changes === 0) throw new HttpError(409, 'An editor is working on it. You can do this as soon as it is back with you.')
}

export async function deleteOwn(context: Context) {
  const state = await loadOwn(context)
  if (state.status !== 'draft') throw new HttpError(409, 'Only a draft can be deleted. Cancel the publishing first.')
  await context.env.DB.prepare("DELETE FROM articles WHERE id = ? AND EXISTS (SELECT 1 FROM article_reviews WHERE article_id = articles.id AND status = 'draft')").bind(state.id).run()
  return done()
}

export async function addOwnPicture(context: Context) {
  await needWriter(context)
  const state = await loadOwn(context)
  needDriver(state)
  return addPicture(context, state)
}

// The editors

/** What a driver has not sent in yet is private. */
async function loadSubmitted(context: Context) {
  const state = await load(context.env, id(context))
  if (state.status === 'draft') throw new HttpError(404, 'This article is not with the editors any more.')
  return state
}

const isWithEditor = ({ status, editorId }: State, userId: number) => status === 'claimed' && editorId === userId

function needEditor(state: State, { user }: Context) {
  if (!isWithEditor(state, user!.id)) throw new HttpError(409, 'You are not the one who is reviewing this article now.')
}

export const listReviews = (context: Context) => list(context, "r.status IN ('submitted', 'claimed', 'returned') AND a.author_id IS NOT ?", context.user!.id)

export async function getReview(context: Context) {
  const state = await loadSubmitted(context)
  return json(await toReview(context, state, isWithEditor(state, context.user!.id)))
}

/** Saves what the editor changed, and gives it to the driver when it is ready. */
export async function editReview(context: Context) {
  const { env, user } = context
  const body = await readBody(context.request)
  const state = await loadSubmitted(context)
  checkRevision(state, body)
  needEditor(state, context)
  const isReady = body.bool('isReady')
  const note = body.optionalText('note', 'The message', MAX_NOTE)
  const wantsCredit = body.bool('wantsCredit')
  if (wantsCredit && !(await env.DB.prepare("SELECT 1 FROM claims WHERE user_id = ? AND status = 'confirmed'").bind(user!.id).first())) {
    throw new HttpError(409, 'Only someone with a confirmed driver profile can be named as editor.')
  }
  const credits = [...state.latest!.credits.filter((userId) => userId !== user!.id), ...(wantsCredit ? [user!.id] : [])]
  const content = await readContent(env, state, body, isReady, credits)
  if (isReady && note === null && isSame(content, state.latest!)) throw new HttpError(409, 'Nothing was changed. Publish it, or write what the driver has to change.')
  await write(context, state, content, isReady ? { status: 'returned', action: 'returned', note } : { status: 'claimed' })
  return done()
}

export async function actOnReview(context: Context) {
  const { user, params } = context
  const body = await readBody(context.request)
  const state = await loadSubmitted(context)
  checkRevision(state, body)
  const action = params[1]
  // Otherwise nobody else would have to agree.
  const needOther = () => {
    if (state.authorId === user!.id) throw new HttpError(403, 'This is your own article, which you can publish without a review.')
  }
  // What an editor didn't give to the driver is forgotten: everything goes on with the last version that both sides saw.
  const version = state.latest ?? state

  if (action === 'claim') {
    needOther()
    if (state.status !== 'submitted' && (state.status !== 'claimed' || state.editorId === user!.id)) throw new HttpError(409, 'This article is not waiting for an editor.')
    await write(context, state, version, { status: 'claimed', editorId: user!.id })
  } else if (action === 'release') {
    needEditor(state, context)
    await write(context, state, version, { status: 'submitted', editorId: null })
  } else if (action === 'publish') {
    needEditor(state, context)
    await write(context, state, version, { status: 'published', action: 'published' })
  } else if (action === 'reject') {
    needEditor(state, context)
    await write(context, state, version, { status: 'draft', action: 'rejected', note: body.optionalText('note', 'The reason', MAX_NOTE) })
  } else if (action === 'reopen') {
    needOther()
    if (state.status !== 'published') throw new HttpError(409, 'This article is not published.')
    await write(context, state, version, { status: 'claimed', editorId: user!.id, action: 'reopened' })
  } else {
    throw new HttpError(404, 'This does not exist.')
  }
  return done()
}

export async function addReviewPicture(context: Context) {
  const state = await loadSubmitted(context)
  needEditor(state, context)
  return addPicture(context, state)
}
