import type { Permission, Todo } from './league'
import { plural } from './names'

export type TodoKind = keyof Todo

/** Everything that can wait for an editor or admin, in the order to show it. */
export const todoKinds = ['reviews', 'articles', 'flagged', 'stories', 'claims', 'newDrivers', 'names'] as const satisfies TodoKind[]

/** Whose decision it is. */
export const todoPermission: Record<TodoKind, Permission> = { reviews: 'writing', articles: 'writing', flagged: 'admin', stories: 'writing', claims: 'admin', newDrivers: 'admin', names: 'admin' }

const texts: Record<TodoKind, (n: number) => string> = {
  reviews: (n) => `${plural(n, 'article')} that you are reviewing`,
  articles: (n) => `${plural(n, 'article')} by drivers to review`,
  flagged: (n) => `${plural(n, 'race report')} flagged by an editor`,
  stories: (n) => `${plural(n, 'race report')} waiting for approval`,
  claims: (n) => `${plural(n, 'driver profile')} to confirm`,
  newDrivers: (n) => `${plural(n, 'new driver')} to approve`,
  names: (n) => `${plural(n, 'request')} for other names`,
}

/** "2 articles by drivers to review" */
export const describeTodo = (kind: TodoKind, count: number) => texts[kind](count)
