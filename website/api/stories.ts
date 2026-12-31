import { isAllowed } from '../shared/league'
import { MAX_FLAG_REASON, MAX_STORY, type ManagedStory, type OwnStory, type Posting, type Story } from '../shared/stories'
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

  // A hidden one stays that way, or a small change would put it back. A flagged one stays with the admins.
  const result = await env.DB.prepare(
    `INSERT INTO stories (race_id, driver_id, user_id, text, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (race_id, driver_id) DO UPDATE SET text = ?4, status = CASE WHEN status = 'hidden' THEN 'hidden' WHEN flagged_at IS NOT NULL THEN 'waiting' ELSE ?5 END, revision = revision + 1 WHERE user_id = ?3`,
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

// What editors and admins do with all of them

export async function listAll({ env }: Context) {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.race_id AS raceId, s.driver_id AS driverId, s.text, s.created_at AS createdAt, s.status, s.revision, s.user_id AS userId, u.posting,
       CASE WHEN s.flagged_at IS NOT NULL THEN json_object('by', COALESCE(f.display_name, f.username), 'reason', s.flag_reason, 'at', s.flagged_at) END AS flag
     FROM stories s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN users f ON f.id = s.flagged_by ORDER BY s.created_at DESC, s.id DESC`,
  ).all<Omit<ManagedStory, 'flag'> & { flag: string | null }>()
  return json(results.map((s) => ({ ...s, flag: s.flag === null ? null : JSON.parse(s.flag) })) satisfies ManagedStory[])
}

/** Why a change of a story did nothing. */
async function explain(context: Context, otherwise: string): Promise<never> {
  if (!(await context.env.DB.prepare('SELECT 1 FROM stories WHERE id = ?').bind(id(context)).first())) throw new HttpError(404, 'This report no longer exists.')
  throw new HttpError(409, otherwise)
}

/** Approves or refuses a story that waits for that. Only admins can do so with their own, and with a flagged one. */
export async function decide(context: Context) {
  const { env, user } = context
  const body = await readBody(context.request)
  const result = await env.DB.prepare(
    `UPDATE stories SET status = ?1, revision = revision + 1, flagged_at = NULL, flagged_by = NULL, flag_reason = NULL
     WHERE id = ?2 AND revision = ?3 AND status = 'waiting' AND (?4 OR (flagged_at IS NULL AND user_id IS NOT ?5))`,
  )
    .bind(body.bool('isApproved') ? 'visible' : 'hidden', id(context), body.int('revision', 'The version'), Number(isAllowed(user!.roles, 'admin')), user!.id)
    .run()
  if (result.meta.changes === 0) await explain(context, 'This report was changed in the meantime, or only an admin can decide about it. Please look at it again.')
  return done()
}

/** Takes a story off the site until an admin has looked at it. From now on its writer needs approval for everything. */
export async function flag(context: Context) {
  const { env, user } = context
  const reason = (await readBody(context.request)).optionalText('reason', 'The reason', MAX_FLAG_REASON)
  const [result] = await env.DB.batch([
    env.DB.prepare("UPDATE stories SET status = 'waiting', revision = revision + 1, flagged_at = ?, flagged_by = ?, flag_reason = ? WHERE id = ? AND status <> 'hidden' AND flagged_at IS NULL").bind(now(), user!.id, reason, id(context)),
    // Not when the first one did nothing, and it never gives someone back what an admin took away.
    env.DB.prepare("UPDATE users SET posting = 'approval' WHERE changes() > 0 AND posting = 'free' AND id = (SELECT user_id FROM stories WHERE id = ?)").bind(id(context)),
  ])
  if (result.meta.changes === 0) await explain(context, 'This report is already flagged or hidden.')
  return done()
}

/** Changes anything about a story, only for admins. A flag stays until they have decided. */
export async function edit(context: Context) {
  const body = await readBody(context.request)
  const status = body.oneOf('status', 'The status', ['visible', 'waiting', 'hidden'] as const)
  const result = await context.env.DB.prepare(
    `UPDATE stories SET text = ?1, status = ?2, revision = revision + 1, flagged_at = CASE ?2 WHEN 'waiting' THEN flagged_at END,
       flagged_by = CASE ?2 WHEN 'waiting' THEN flagged_by END, flag_reason = CASE ?2 WHEN 'waiting' THEN flag_reason END WHERE id = ?3 AND revision = ?4`,
  )
    .bind(body.text('text', 'The text', MAX_STORY), status, id(context), body.int('revision', 'The version'))
    .run()
  if (result.meta.changes === 0) await explain(context, 'This report was changed in the meantime. Please read it again.')
  return done()
}

export async function remove(context: Context) {
  const result = await context.env.DB.prepare('DELETE FROM stories WHERE id = ?').bind(id(context)).run()
  if (result.meta.changes === 0) throw new HttpError(404, 'This report no longer exists.')
  return done()
}
