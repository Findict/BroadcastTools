import { isAllowed, type Role, type Todo } from '../shared/league'
import type { CurrentUser, Env } from './http'

/** Always admin, whatever the database says. */
export const isOwner = (env: Env, discordId: string) => (env.ADMIN_DISCORD_IDS ?? '').split(/[\s,]+/).includes(discordId)

/** All roles of a user, as one text. */
export const ROLES = '(SELECT group_concat(role) FROM user_roles WHERE user_id = u.id) AS roles'

export const readRoles = (env: Env, row: { discord_id: string; roles: string | null }): Role[] => (isOwner(env, row.discord_id) ? ['admin'] : ((row.roles?.split(',') ?? []) as Role[]))

/** What waits for this user. */
export async function getTodo(env: Env, user: CurrentUser): Promise<Todo> {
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
