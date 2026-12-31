import type { Result } from './league'

/*
 * The order that the stewards gave a race, next to the order on track.
 * Used by the API, which stores and applies it, and by the site, which suggests one.
 */

type TrackResult = Pick<Result, 'driverId' | 'position' | 'status'>

/** A driver in a final order, which starts with the winner. */
export interface Place {
  driverId: number
  isDisqualified: boolean
}

/** What is stored of each driver: where the stewards put them, and how it was on track at that moment. */
export interface OrderRow extends Place {
  place: number
  trackPosition: number
  trackStatus: string
}

/** What decides where a driver can be in the order. */
type Placed = Place & { status: string; trackPosition: number }

export const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position

/** First whoever finished, then whoever did not, and then whoever is disqualified. */
export const getGroup = (r: { status: string; isDisqualified: boolean }) => (r.isDisqualified ? 2 : r.status === 'dnf' ? 1 : 0)

const inGroups = <T extends { status: string; isDisqualified: boolean }>(results: T[]) => [0, 1, 2].flatMap((group) => results.filter((r) => getGroup(r) === group))

/**
 * Gives each driver their final position.
 * The results on track can be corrected afterwards. Whoever is gone is left out, and whoever is new comes right after the driver
 * who was ahead of them on track. So there is always an order that makes sense, also before a steward has looked at it again.
 */
export function applyOrder(results: TrackResult[], rows: OrderRow[]) {
  const old = new Map(rows.map((r) => [r.driverId, r]))
  const track = results.map((r) => ({ ...r, isDisqualified: old.get(r.driverId)?.isDisqualified ?? false })).sort(byPosition)
  const ordered = track.filter((r) => old.has(r.driverId)).sort((a, b) => old.get(a.driverId)!.place - old.get(b.driverId)!.place)
  track.forEach((result, index) => {
    if (!old.has(result.driverId)) ordered.splice(index === 0 ? 0 : ordered.indexOf(track[index - 1]) + 1, 0, result)
  })
  // Some old races have an unknown position in between, which stays that way.
  return inGroups(ordered).map(({ driverId, isDisqualified }, index) => ({ driverId, isDisqualified, position: track[index].position }))
}

/** Whether the results on track are different from when the stewards made their order. */
export function isOutdated(results: TrackResult[], rows: OrderRow[]) {
  const old = new Map(rows.map((r) => [r.driverId, r]))
  return results.length !== rows.length || results.some((r) => old.get(r.driverId)?.trackPosition !== r.position || old.get(r.driverId)?.trackStatus !== r.status)
}

/** Why this can't be the order of these results, or null when it can. */
export function findOrderError(results: TrackResult[], order: Place[]): string | null {
  const status = new Map(results.map((r) => [r.driverId, r.status]))
  if (order.length !== results.length || new Set(order.map((p) => p.driverId)).size !== order.length || order.some((p) => !status.has(p.driverId))) return 'The order needs every driver of the race once.'
  const groups = order.map((p) => getGroup({ ...p, status: status.get(p.driverId)! }))
  if (groups.some((group, index) => group < groups[index - 1])) return 'Drivers who finished come first, then those who did not, and then those who are disqualified.'
  return null
}

/** Disqualifies a driver, or undoes that. Then they are back behind the last one of their group who was ahead of them on track. */
export function setDisqualified<T extends Placed>(current: T[], driverId: number, isDisqualified: boolean): T[] {
  const driver = { ...current.find((r) => r.driverId === driverId)!, isDisqualified }
  const others = current.filter((r) => r.driverId !== driverId)
  const ahead = others.findLastIndex((r) => getGroup(r) === getGroup(driver) && r.trackPosition < driver.trackPosition)
  others.splice(ahead + 1, 0, driver)
  return inGroups(others)
}

/** What the report of an incident changes for a driver. */
export interface OrderChange {
  /** The number of positions they lose, or get back when that is negative. */
  dropped: number
  /** Undefined when that stays as it is. */
  isDisqualified?: boolean
}

/**
 * The order after a report. Only a suggestion: with more than one penalty it depends on which one goes first.
 * Whoever did not finish has no positions to lose.
 * @param current In the order as it is now.
 */
export function suggestOrder(current: Placed[], changes: Map<number, OrderChange>): Place[] {
  let all = inGroups(current)
  for (const [driverId, { isDisqualified }] of changes) {
    if (isDisqualified !== undefined && all.some((r) => r.driverId === driverId && r.isDisqualified !== isDisqualified)) all = setDisqualified(all, driverId, isDisqualified)
  }

  const finished = all.filter((r) => getGroup(r) === 0)
  const move = (driver: Placed) => {
    const from = finished.indexOf(driver)
    finished.splice(from, 1)
    finished.splice(Math.max(0, from + changes.get(driver.driverId)!.dropped), 0, driver)
  }
  const dropped = (r: Placed) => changes.get(r.driverId)?.dropped ?? 0
  // Whoever is closest to where they are going moves first, so they don't push each other away.
  const [down, up] = [finished.filter((r) => dropped(r) > 0).reverse(), finished.filter((r) => dropped(r) < 0)]
  for (const driver of [...down, ...up]) move(driver)
  return [...finished, ...all.filter((r) => getGroup(r) > 0)].map(({ driverId, isDisqualified }) => ({ driverId, isDisqualified }))
}
