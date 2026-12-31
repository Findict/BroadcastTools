import { done, HttpError, json, now, readBody, type Context, type Fields } from './http'
import { changed, save } from './league'

/** Which profiles can't be claimed any more. Not by whom, as that is only for admins. */
export async function listClaimed({ env }: Context) {
  const { results } = await env.DB.prepare('SELECT driver_id FROM claims').all<{ driver_id: number }>()
  return json(results.map((c) => c.driver_id))
}

export async function claimDriver({ env, request, user }: Context) {
  const driverId = (await readBody(request)).int('driverId', 'The driver')

  const [driver, own, other] = await env.DB.batch([
    env.DB.prepare('SELECT id FROM drivers WHERE id = ?').bind(driverId),
    env.DB.prepare('SELECT driver_id FROM claims WHERE user_id = ?').bind(user!.id),
    env.DB.prepare('SELECT user_id FROM claims WHERE driver_id = ? AND user_id <> ?').bind(driverId, user!.id),
  ])
  if (driver.results.length === 0) throw new HttpError(404, 'This driver does not exist.')
  if (own.results.length > 0) throw new HttpError(409, 'You already have a driver profile. Let go of that one first.')
  if (other.results.length > 0) throw new HttpError(409, 'Someone else already claimed this driver.')

  await env.DB.prepare("INSERT INTO claims (user_id, driver_id, status, created_at) VALUES (?, ?, 'provisional', ?)").bind(user!.id, driverId, now()).run()
  return done()
}

export async function releaseDriver({ env, user }: Context) {
  await env.DB.prepare('DELETE FROM claims WHERE user_id = ?').bind(user!.id).run()
  return done()
}

/** Links a user with a driver, confirms their claim, or removes it when there is no driver. */
export async function setDriver({ env, request, params }: Context) {
  const userId = Number(params[0])
  const driverId = (await readBody(request)).optionalInt('driverId', 'The driver')

  if (driverId === null) {
    await env.DB.prepare('DELETE FROM claims WHERE user_id = ?').bind(userId).run()
    return done()
  }

  const [member, driver, other] = await env.DB.batch([
    env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(userId),
    env.DB.prepare('SELECT id FROM drivers WHERE id = ?').bind(driverId),
    env.DB.prepare('SELECT user_id FROM claims WHERE driver_id = ? AND user_id <> ?').bind(driverId, userId),
  ])
  if (member.results.length === 0) throw new HttpError(404, 'This user does not exist.')
  if (driver.results.length === 0) throw new HttpError(404, 'This driver does not exist.')
  if (other.results.length > 0) throw new HttpError(409, 'This driver is already linked with someone else, or claimed by them. Remove that first.')

  await env.DB.batch([
    // Names that they wanted for one driver are not meant for another.
    env.DB.prepare('DELETE FROM name_requests WHERE user_id IN (SELECT user_id FROM claims WHERE user_id = ? AND driver_id <> ?)').bind(userId, driverId),
    env.DB.prepare(
      `INSERT INTO claims (user_id, driver_id, status, created_at) VALUES (?1, ?2, 'confirmed', ?3)
       ON CONFLICT (user_id) DO UPDATE SET driver_id = ?2, status = 'confirmed'`,
    ).bind(userId, driverId, now()),
  ])
  return done()
}

const readNames = (body: Fields) => ({ name: body.text('name', 'The name', 40), nickname: body.optionalText('nickname', 'The nickname', 40) })

/** Changes the nationality on their own profile. That needs no approval, and publishing from the app keeps it. */
export async function setFlag({ env, request, user }: Context) {
  const flagCode = (await readBody(request)).flag()
  const result = await save(
    env,
    env.DB.prepare("UPDATE drivers SET flag_code = ?, has_own_flag = 1 WHERE id = (SELECT driver_id FROM claims WHERE user_id = ? AND status = 'confirmed')").bind(flagCode, user!.id),
  )
  if (result.meta.changes === 0) throw new HttpError(403, 'An admin first has to confirm which driver you are.')
  return done()
}

/** Asks for other names on their own profile. Nothing changes until an admin approves it. */
export async function requestNames({ env, request, user }: Context) {
  const { name, nickname } = readNames(await readBody(request))

  const driver = await env.DB.prepare("SELECT d.id, d.name, d.nickname FROM claims c JOIN drivers d ON d.id = c.driver_id WHERE c.user_id = ? AND c.status = 'confirmed'")
    .bind(user!.id)
    .first<{ id: number; name: string; nickname: string | null }>()
  if (!driver) throw new HttpError(403, 'An admin first has to confirm which driver you are.')
  if (name === driver.name && nickname === driver.nickname) throw new HttpError(400, 'These already are your names.')
  if (await env.DB.prepare('SELECT 1 FROM drivers WHERE name = ? AND id <> ?').bind(name, driver.id).first()) throw new HttpError(409, 'There already is a driver with this name.')

  await env.DB.prepare('INSERT INTO name_requests (user_id, name, nickname, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (user_id) DO UPDATE SET name = ?2, nickname = ?3, created_at = ?4')
    .bind(user!.id, name, nickname, now())
    .run()
  return done()
}

const deleteRequest = (env: Context['env'], userId: number) => env.DB.prepare('DELETE FROM name_requests WHERE user_id = ?').bind(userId)

export async function withdrawNames({ env, user }: Context) {
  await deleteRequest(env, user!.id).run()
  return done()
}

export async function rejectNames({ env, params }: Context) {
  return changed(await deleteRequest(env, Number(params[0])).run())
}

/** Gives the driver exactly the names that the admin saw, so not what someone changed them to in the meantime. */
export async function approveNames({ env, request, params }: Context) {
  const userId = Number(params[0])
  const { name, nickname } = readNames(await readBody(request))
  const wanted = await env.DB.prepare('SELECT name, nickname FROM name_requests WHERE user_id = ?').bind(userId).first<{ name: string; nickname: string | null }>()
  if (wanted?.name !== name || wanted.nickname !== nickname) throw new HttpError(409, 'This request was changed or withdrawn. Please look again.')

  return changed(
    await save(
      env,
      env.DB.prepare('UPDATE drivers SET name = ?, nickname = ?, has_approved_names = 1 WHERE id = (SELECT driver_id FROM claims WHERE user_id = ?)').bind(name, nickname, userId),
      deleteRequest(env, userId),
    ),
  )
}
