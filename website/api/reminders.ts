import { isAllowed } from '../shared/league'
import { getNextMoment, type Reminder } from '../shared/reminders'
import { describeTodo, todoKinds, todoPermission, type TodoKind } from '../shared/todo'
import { DiscordError } from './discord'
import { done, HttpError, now, readBody, type Context, type CurrentUser, type Env } from './http'
import { makeEmbed, sendPrivately } from './messages'
import { getTodo, readRoles, ROLES } from './users'

/*
 * A private message for editors and admins about what is waiting for them, on the days and at the time that they choose.
 * Nothing is sent when nothing is waiting.
 */

/** Each takes two requests to Discord and a few to the database, see AT_ONCE in messages.ts. */
const AT_ONCE = 5

/** When Discord can't be reached, in seconds. */
const TRY_AGAIN = 900

interface Row {
  days: string
  time: string
  time_zone: string
  kinds: string
  next_at: number | null
  origin: string
  is_blocked: number
}

const getKinds = (user: CurrentUser): TodoKind[] => todoKinds.filter((kind) => isAllowed(user.roles, todoPermission[kind]))

/** Null for who can't get any. */
export async function getReminder(env: Env, user: CurrentUser): Promise<Reminder | null> {
  const kinds = getKinds(user)
  if (!env.DISCORD_BOT_TOKEN || kinds.length === 0) return null
  const row = await env.DB.prepare('SELECT * FROM reminders WHERE user_id = ?').bind(user.id).first<Row>()
  if (!row) return { isOn: false, days: [0, 1, 2, 3, 4, 5, 6], time: '18:00', timeZone: 'Europe/Amsterdam', kinds, isBlocked: false }
  const chosen = JSON.parse(row.kinds) as TodoKind[]
  return { isOn: row.next_at !== null, days: JSON.parse(row.days), time: row.time, timeZone: row.time_zone, kinds: kinds.filter((kind) => chosen.includes(kind)), isBlocked: row.is_blocked === 1 }
}

function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

export async function setReminder({ env, request, url, user }: Context) {
  const body = await readBody(request)
  const isOn = body.bool('isOn')
  const days = [...new Set(body.list('days', 'The list of days', 7))].sort() as number[]
  const kinds = [...new Set(body.list('kinds', 'The list of subjects', todoKinds.length))] as TodoKind[]
  const time = body.matching('time', 'The time', /^([01]\d|2[0-3]):[0-5]\d$/)
  const timeZone = body.text('timeZone', 'The time zone')
  if (days.some((day) => ![0, 1, 2, 3, 4, 5, 6].includes(day))) throw new HttpError(400, 'The list of days is not valid.')
  if (kinds.some((kind) => !getKinds(user!).includes(kind))) throw new HttpError(400, 'The list of subjects is not valid.')
  if (time === null || !isTimeZone(timeZone)) throw new HttpError(400, 'The time is not valid.')
  if (days.length === 0) throw new HttpError(400, 'Choose at least one day, or turn the reminder off.')
  if (kinds.length === 0) throw new HttpError(400, 'Choose at least one subject, or turn the reminder off.')

  const nextAt = isOn ? getNextMoment({ days, time, timeZone }, new Date()).getTime() / 1000 : null
  await env.DB.prepare(
    `INSERT INTO reminders (user_id, days, time, time_zone, kinds, next_at, origin) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT (user_id) DO UPDATE SET days = ?2, time = ?3, time_zone = ?4, kinds = ?5, next_at = ?6, origin = ?7`,
  ).bind(user!.id, JSON.stringify(days), time, timeZone, JSON.stringify(kinds), nextAt, url.origin).run()
  return done()
}

/** Null when nothing is waiting. */
async function describe(env: Env, user: CurrentUser, row: Pick<Row, 'kinds' | 'origin'>) {
  const todo = await getTodo(env, user)
  const chosen = JSON.parse(row.kinds) as TodoKind[]
  const lines = getKinds(user).filter((kind) => chosen.includes(kind) && todo[kind] > 0).map((kind) => `- ${describeTodo(kind, todo[kind])}`)
  return lines.length === 0 ? null : makeEmbed(env, row.origin, { title: 'This is waiting for you', path: '/manage', text: lines.join('\n'), picture: null })
}

/** Shows right away what it looks like, and whether the bot can reach them. */
export async function testReminder({ env, user }: Context) {
  const row = await env.DB.prepare('UPDATE reminders SET tested_at = ?1 WHERE user_id = ?2 AND (tested_at IS NULL OR tested_at < ?1 - 30) RETURNING kinds, origin').bind(now(), user!.id).first<Pick<Row, 'kinds' | 'origin'>>()
  if (!row) throw new HttpError(429, 'Turn the reminder on first, and wait half a minute before you try that again.')
  const message = (await describe(env, user!, row)) ?? (await makeEmbed(env, row.origin, { title: 'This works!', path: '/me', text: 'Nothing is waiting for you right now. Then you get no reminder either.', picture: null }))
  await sendPrivately(env, user!.id, user!.discordId, message)
  return done()
}

/** Runs every few minutes. Returns how many it looked at. */
export async function sendReminders(env: Env) {
  if (!env.DISCORD_BOT_TOKEN) return 0
  const { results } = await env.DB.prepare(`SELECT r.*, u.id, u.discord_id, ${ROLES} FROM reminders r JOIN users u ON u.id = r.user_id WHERE r.next_at <= ? ORDER BY r.next_at LIMIT ${AT_ONCE}`)
    .bind(now()).all<Row & { id: number; discord_id: string; roles: string | null }>()
  for (const row of results) {
    const next = getNextMoment({ days: JSON.parse(row.days), time: row.time, timeZone: row.time_zone }, new Date()).getTime() / 1000
    // First this, so nobody gets it twice.
    const { meta } = await env.DB.prepare('UPDATE reminders SET next_at = ? WHERE user_id = ? AND next_at = ?').bind(next, row.id, row.next_at).run()
    if (meta.changes === 0) continue
    try {
      const message = await describe(env, { id: row.id, discordId: row.discord_id, roles: readRoles(env, row) }, row)
      if (message) await sendPrivately(env, row.id, row.discord_id, message)
    } catch (error) {
      if (!(error instanceof DiscordError)) console.error(error)
      // Trying again doesn't help when someone doesn't want messages.
      else if ([400, 403, 404].includes(error.discordStatus ?? 0)) continue
      await env.DB.prepare('UPDATE reminders SET next_at = ? WHERE user_id = ? AND next_at = ?').bind(Math.min(next, now() + TRY_AGAIN), row.id, next).run()
    }
  }
  return results.length
}
