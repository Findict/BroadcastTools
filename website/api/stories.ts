import { MAX_STORY, postings, type OwnStory, type Posting, type Story } from '../shared/stories'
import { done, HttpError, json, now, readBody, type Context } from './http'
import { id } from './league'

const PUBLIC = 'id, race_id AS raceId, driver_id AS driverId, text, created_at AS createdAt'
const OWN = `${PUBLIC}, status, revision`

const listVisible = async ({ env }: Context, where: string, value: number) =>
  json((await env.DB.prepare(`SELECT ${PUBLIC} FROM stories WHERE status = 'visible' AND ${where} = ? ORDER BY created_at DESC, id DESC`).bind(value).all<Story>()).results)

export const listOfRace = (context: Context) => listVisible(context, 'race_id', id(context))
export const listOfDriver = (context: Context) => listVisible(context, 'driver_id', id(context))

// What drivers do with their own

/** Only what they wrote themselves, so not what someone else wrote as that driver. */
export async function listOwn({ env, user }: Context) {
  return json((await env.DB.prepare(`SELECT ${OWN} FROM stories WHERE user_id = ? ORDER BY created_at DESC, id DESC`).bind(user!.id).all<OwnStory>()).results)
}

/** Posts or changes their own story about a race. */
export async function setOwn(context: Context) {
  const { env, user } = context
  const raceId = id(context)
  const text = (await readBody(context.request)).text('text', 'The text', MAX_STORY)

  const writer = await env.DB.prepare("SELECT c.driver_id AS driverId, u.posting FROM users u LEFT JOIN claims c ON c.user_id = u.id AND c.status = 'confirmed' WHERE u.id = ?")
    .bind(user!.id)
    .first<{ driverId: number | null; posting: Posting }>()
  if (!writer?.driverId) throw new HttpError(403, 'You can write reports once an admin has confirmed your driver profile.')
  if (writer.posting === 'blocked') throw new HttpError(403, 'You are not allowed to post reports.')
  if (!(await env.DB.prepare('SELECT 1 FROM results WHERE race_id = ? AND driver_id = ?').bind(raceId, writer.driverId).first())) throw new HttpError(409, 'You can only write about races that you were in.')

  // One that an admin has hidden stays that way, or a small change would put it back.
  const result = await env.DB.prepare(
    `INSERT INTO stories (race_id, driver_id, user_id, text, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (race_id, driver_id) DO UPDATE SET text = ?4, status = CASE status WHEN 'hidden' THEN 'hidden' ELSE ?5 END, revision = revision + 1 WHERE user_id = ?3`,
  )
    .bind(raceId, writer.driverId, user!.id, text, writer.posting === 'free' ? 'visible' : 'waiting', now())
    .run()
  if (result.meta.changes === 0) throw new HttpError(409, 'There already is a report of this driver about this race, by another account.')
  return done()
}

/** Always possible, also for someone who can't post any more. */
export async function deleteOwn(context: Context) {
  const result = await context.env.DB.prepare('DELETE FROM stories WHERE race_id = ? AND user_id = ?').bind(id(context), context.user!.id).run()
  if (result.meta.changes === 0) throw new HttpError(404, 'This report no longer exists.')
  return done()
}

// What admins do with all of them

export async function listAll({ env }: Context) {
  return json((await env.DB.prepare(`SELECT ${OWN} FROM stories ORDER BY created_at DESC, id DESC`).all<OwnStory>()).results)
}

export async function edit(context: Context) {
  const { env } = context
  const body = await readBody(context.request)
  const status = body.oneOf('status', 'The status', ['visible', 'waiting', 'hidden'] as const)
  const result = await env.DB.prepare('UPDATE stories SET text = ?, status = ?, revision = revision + 1 WHERE id = ? AND revision = ?')
    .bind(body.text('text', 'The text', MAX_STORY), status, id(context), body.int('revision', 'The version'))
    .run()
  if (result.meta.changes === 0) {
    if (!(await env.DB.prepare('SELECT 1 FROM stories WHERE id = ?').bind(id(context)).first())) throw new HttpError(404, 'This report no longer exists.')
    throw new HttpError(409, 'This report was changed in the meantime. Please read it again.')
  }
  return done()
}

export async function remove(context: Context) {
  const result = await context.env.DB.prepare('DELETE FROM stories WHERE id = ?').bind(id(context)).run()
  if (result.meta.changes === 0) throw new HttpError(404, 'This report no longer exists.')
  return done()
}

export async function setPosting(context: Context) {
  const posting = (await readBody(context.request)).oneOf('posting', 'The choice', postings)
  const result = await context.env.DB.prepare('UPDATE users SET posting = ? WHERE id = ?').bind(posting, id(context)).run()
  if (result.meta.changes === 0) throw new HttpError(404, 'This user does not exist.')
  return done()
}
