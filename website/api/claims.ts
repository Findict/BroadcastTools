import { done, HttpError, json, now, readBody, type Context } from './http'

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

  await env.DB.prepare(
    `INSERT INTO claims (user_id, driver_id, status, created_at) VALUES (?1, ?2, 'confirmed', ?3)
     ON CONFLICT (user_id) DO UPDATE SET driver_id = ?2, status = 'confirmed'`,
  )
    .bind(userId, driverId, now())
    .run()
  return done()
}
