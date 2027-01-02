import { isAllowed, roles, type AppKey, type Claim, type Me, type Member, type Role, type Todo } from '../shared/league'
import { postings, type Posting } from '../shared/stories'
import { discordUrl, getUserAgent } from './discord'
import { done, HttpError, json, now, readBody, type Context, type CurrentUser, type Env } from './http'
import { getNotifications } from './messages'

const SESSION_SECONDS = 30 * 24 * 3600
const LOGIN_SECONDS = 10 * 60
const CODE_SECONDS = 2 * 60

/*
 * Signing in:
 * 1. The site makes up a secret, and sends its hash ("challenge") along to /auth/login.
 * 2. We send the visitor to Discord, which sends them back to /auth/callback with a code of its own.
 * 3. We ask Discord who that is, and send them back to the site with a code of ours.
 * 4. The site trades that code for a session, but only together with the secret of step 1.
 * So a link from someone else can't sign you in to their account, and a code that leaks is of no use.
 */

export async function login({ env, url }: Context) {
  const challenge = url.searchParams.get('challenge') ?? ''
  if (!/^[\w-]{43}$/.test(challenge)) throw new HttpError(400, 'The request is not valid.')

  const state = randomToken()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM logins WHERE expires_at < ?').bind(now()),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO logins (state_hash, challenge, expires_at) VALUES (?, ?, ?)').bind(await hash(state), challenge, now() + LOGIN_SECONDS),
  ])

  const target = new URL('/oauth2/authorize', discordUrl(env))
  target.search = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    redirect_uri: redirectUri(url),
    response_type: 'code',
    scope: 'identify',
    prompt: 'none',
    state,
  }).toString()

  return redirect(target.toString())
}

export async function callback({ env, url }: Context) {
  const state = url.searchParams.get('state') ?? ''
  const attempt = await env.DB.prepare('DELETE FROM logins WHERE state_hash = ? AND code_hash IS NULL AND expires_at >= ? RETURNING challenge')
    .bind(await hash(state), now())
    .first<{ challenge: string }>()

  if (!attempt) return backToSite(env, { error: 'expired' })

  // Without a code they pressed "Cancel".
  const discordCode = url.searchParams.get('code')
  if (!discordCode) return backToSite(env, { error: 'cancelled' })

  const profile = await getDiscordProfile(env, discordCode, redirectUri(url))
  if (!profile) return backToSite(env, { error: 'discord' })

  const user = await env.DB.prepare(
    `INSERT INTO users (discord_id, username, display_name, avatar, created_at, last_login_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT (discord_id) DO UPDATE SET username = ?2, display_name = ?3, avatar = ?4, last_login_at = ?5
     RETURNING id`,
  )
    .bind(profile.id, profile.username, profile.global_name ?? null, profile.avatar ?? null, now())
    .first<{ id: number }>()

  const code = randomToken()
  await env.DB.prepare('INSERT INTO logins (state_hash, challenge, code_hash, user_id, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await hash(randomToken()), attempt.challenge, await hash(code), user!.id, now() + CODE_SECONDS)
    .run()

  return backToSite(env, { code })
}

export async function createSession({ env, request }: Context) {
  const body = await readBody(request)
  const code = body.text('code', 'The code')
  const verifier = body.text('verifier', 'The code')

  const attempt = await env.DB.prepare('DELETE FROM logins WHERE code_hash = ? AND challenge = ? AND expires_at >= ? RETURNING user_id')
    .bind(await hash(code), await hash(verifier), now())
    .first<{ user_id: number }>()

  if (!attempt) throw new HttpError(400, 'Signing in took too long. Please try again.')

  const token = randomToken()
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await hash(token), attempt.user_id, now() + SESSION_SECONDS)
    .run()

  return json({ token })
}

export async function logout({ env, request }: Context) {
  const token = getToken(request)
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(token)).run()
  return done()
}

/** All roles of a user, as one text. */
const ROLES = '(SELECT group_concat(role) FROM user_roles WHERE user_id = u.id) AS roles'

const readRoles = (env: Env, row: { discord_id: string; roles: string | null }): Role[] => (isOwner(env, row.discord_id) ? ['admin'] : ((row.roles?.split(',') ?? []) as Role[]))

export async function getCurrentUser(env: Env, request: Request): Promise<CurrentUser | null> {
  const token = getToken(request)
  if (!token) return null

  const tokenHash = await hash(token)
  const row = await env.DB.prepare(`SELECT u.id, u.discord_id, ${ROLES}, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at >= ?`)
    .bind(tokenHash, now())
    .first<{ id: number; discord_id: string; roles: string | null; expires_at: number }>()

  if (!row) return null

  // Whoever keeps visiting stays signed in.
  if (row.expires_at < now() + SESSION_SECONDS / 2) {
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').bind(now() + SESSION_SECONDS, tokenHash).run()
  }

  return { id: row.id, discordId: row.discord_id, roles: readRoles(env, row) }
}

/** For the broadcasting app, which has a key of its own. Someone who loses their rights can't use their key any more either. */
export async function getAppUser(env: Env, request: Request): Promise<CurrentUser | null> {
  const token = getToken(request)
  if (!token) return null

  const tokenHash = await hash(token)
  const row = await env.DB.prepare(`SELECT u.id, u.discord_id, ${ROLES} FROM app_keys k JOIN users u ON u.id = k.user_id WHERE k.token_hash = ?`)
    .bind(tokenHash)
    .first<{ id: number; discord_id: string; roles: string | null }>()

  if (!row) return null

  await env.DB.prepare('UPDATE app_keys SET last_used_at = ? WHERE token_hash = ?').bind(now(), tokenHash).run()
  return { id: row.id, discordId: row.discord_id, roles: readRoles(env, row) }
}

const MAX_KEYS = 10

export async function listKeys({ env, user }: Context) {
  const { results } = await env.DB.prepare('SELECT id, created_at AS createdAt, last_used_at AS lastUsedAt FROM app_keys WHERE user_id = ? ORDER BY id DESC').bind(user!.id).all<AppKey>()
  return json(results)
}

/** Returns the address and the key in one, so there is only one thing to copy. */
export async function createKey({ env, url, user }: Context) {
  const token = randomToken()
  const { meta } = await env.DB.prepare('INSERT INTO app_keys (user_id, token_hash, created_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM app_keys WHERE user_id = ?1) < ?4')
    .bind(user!.id, await hash(token), now(), MAX_KEYS)
    .run()
  if (meta.changes === 0) throw new HttpError(409, 'You have a lot of codes already. Remove one first.')
  return json({ code: `${url.origin}/#${token}` }, { status: 201 })
}

export async function deleteKey({ env, params, user }: Context) {
  await env.DB.prepare('DELETE FROM app_keys WHERE id = ? AND user_id = ?').bind(Number(params[0]), user!.id).run()
  return done()
}

export async function getMe({ env, user }: Context) {
  const [[member], todo, notifications, returned] = await Promise.all([
    getMembers(env, user!.id),
    getTodo(env, user!),
    getNotifications(env, user!.id),
    env.DB.prepare("SELECT COUNT(*) AS n FROM article_reviews r JOIN articles a ON a.id = r.article_id WHERE a.author_id = ? AND r.status = 'returned'").bind(user!.id).first<number>('n'),
  ])
  const { id, name, avatarUrl, roles, claim, nameRequest, driverRequest, posting } = member
  return json({ id, name, avatarUrl, roles, claim, nameRequest, driverRequest, posting, notifications, returnedArticles: returned ?? 0, todo } satisfies Me)
}

async function getTodo(env: Env, user: CurrentUser): Promise<Todo> {
  const isAdmin = isAllowed(user.roles, 'admin')
  if (!isAdmin && !isAllowed(user.roles, 'writing')) return { stories: 0, flagged: 0, claims: 0, names: 0, newDrivers: 0, articles: 0, reviews: 0 }
  // Like in stories.ts: only an admin can approve their own.
  const todo = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM stories WHERE status = 'waiting' AND flagged_at IS NULL AND (?1 OR user_id IS NOT ?2)) AS stories,
            (SELECT COUNT(*) FROM stories WHERE flagged_at IS NOT NULL AND ?1) AS flagged,
            (SELECT COUNT(*) FROM claims WHERE status = 'provisional' AND ?1) AS claims,
            (SELECT COUNT(*) FROM name_requests WHERE ?1) AS names,
            (SELECT COUNT(*) FROM driver_requests WHERE ?1) AS newDrivers,
            (SELECT COUNT(*) FROM article_reviews r JOIN articles a ON a.id = r.article_id WHERE r.status = 'submitted' AND a.author_id IS NOT ?2) AS articles,
            (SELECT COUNT(*) FROM article_reviews WHERE status = 'claimed' AND editor_id = ?2) AS reviews`,
  )
    .bind(Number(isAdmin), user.id)
    .first<Todo>()
  return todo!
}

export async function listMembers({ env }: Context) {
  return json(await getMembers(env))
}

/** Replaces the roles of a member, and whether they can post race reports. */
export async function setAccess({ env, request, params }: Context) {
  const body = await readBody(request)
  const wanted = new Set(body.list('roles', 'The list of roles', roles.length) as Role[])
  if ([...wanted].some((role) => !roles.includes(role))) throw new HttpError(400, 'The list of roles is not valid.')
  const posting = body.oneOf('posting', 'The choice about race reports', postings)
  const [member] = await getMembers(env, Number(params[0]))
  if (!member) throw new HttpError(404, 'This user does not exist.')
  if (member.isOwner && !wanted.has('admin')) throw new HttpError(409, 'This is an owner of the site, who is always admin.')

  await env.DB.batch([
    env.DB.prepare('UPDATE users SET posting = ? WHERE id = ?').bind(posting, member.id),
    env.DB.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(member.id),
    env.DB.prepare('INSERT INTO user_roles (user_id, role) SELECT ?, value FROM json_each(?)').bind(member.id, JSON.stringify([...wanted])),
  ])
  return done()
}

async function getMembers(env: Env, id?: number): Promise<Member[]> {
  const { results } = await env.DB.prepare(
    `SELECT u.*, ${ROLES}, c.driver_id, c.status, n.name AS new_name, n.nickname AS new_nickname, d.name AS driver_name, d.flag_code AS driver_flag
     FROM users u LEFT JOIN claims c ON c.user_id = u.id LEFT JOIN name_requests n ON n.user_id = u.id LEFT JOIN driver_requests d ON d.user_id = u.id
     ${id === undefined ? '' : 'WHERE u.id = ?'} ORDER BY COALESCE(u.display_name, u.username) COLLATE NOCASE`,
  )
    .bind(...(id === undefined ? [] : [id]))
    .all<{
      id: number; discord_id: string; username: string; display_name: string | null; avatar: string | null; roles: string | null
      created_at: number; last_login_at: number; driver_id: number | null; status: Claim['status'] | null; new_name: string | null; new_nickname: string | null; posting: Posting
      driver_name: string | null; driver_flag: string | null
    }>()

  return results.map((u) => ({
    id: u.id,
    name: u.display_name ?? u.username,
    username: u.username,
    avatarUrl: u.avatar ? `https://cdn.discordapp.com/avatars/${u.discord_id}/${u.avatar}.webp?size=128` : null,
    roles: readRoles(env, u),
    isOwner: isOwner(env, u.discord_id),
    claim: u.driver_id && u.status ? { driverId: u.driver_id, status: u.status } : null,
    nameRequest: u.new_name === null ? null : { name: u.new_name, nickname: u.new_nickname },
    driverRequest: u.driver_name && u.driver_flag ? { name: u.driver_name, flagCode: u.driver_flag } : null,
    posting: u.posting,
    createdAt: u.created_at,
    lastLoginAt: u.last_login_at,
  }))
}

interface DiscordProfile {
  id: string
  username: string
  global_name?: string | null
  avatar?: string | null
}

async function getDiscordProfile(env: Env, code: string, redirectUri: string): Promise<DiscordProfile | null> {
  const userAgent = getUserAgent(env)

  const tokenResponse = await fetch(new URL('/api/v10/oauth2/token', discordUrl(env)), {
    method: 'POST',
    headers: { 'User-Agent': userAgent },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }),
  })
  if (!tokenResponse.ok) {
    console.error('Discord refused the code', tokenResponse.status, await tokenResponse.text())
    return null
  }

  // Only used right here, and not kept.
  const { access_token } = await tokenResponse.json<{ access_token: string }>()
  const profileResponse = await fetch(new URL('/api/v10/users/@me', discordUrl(env)), {
    headers: { Authorization: `Bearer ${access_token}`, 'User-Agent': userAgent },
  })
  if (!profileResponse.ok) {
    console.error('Discord did not tell who this is', profileResponse.status)
    return null
  }

  return profileResponse.json<DiscordProfile>()
}

const redirectUri = (url: URL) => `${url.origin}/api/auth/callback`

const isOwner = (env: Env, discordId: string) => (env.ADMIN_DISCORD_IDS ?? '').split(/[\s,]+/).includes(discordId)

const redirect = (location: string) => new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } })

/** Behind the "#", as that part never ends up in the log of a server. */
const backToSite = (env: Env, result: Record<string, string>) => redirect(`${env.SITE_URL}/login#${new URLSearchParams(result)}`)

const getToken = (request: Request) => /^Bearer ([\w-]{43})$/.exec(request.headers.get('Authorization') ?? '')?.[1]

const randomToken = () => base64Url(crypto.getRandomValues(new Uint8Array(32)))

async function hash(text: string) {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
