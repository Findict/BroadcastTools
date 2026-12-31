import type { Result } from './league'

/*
 * The order that the stewards gave a race, next to the order on track.
 * Used by the API, which stores and applies it, and by the site, which suggests one.
 */

type TrackResult = Pick<Result, 'driverId' | 'position' | 'status'>

/** What is stored of each driver: where the stewards put them, and how it was on track at that moment. */
export interface OrderRow {
  driverId: number
  place: number
  trackPosition: number
  trackStatus: string
}

export const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position

/** Whoever finished is never behind someone who didn't. */
const finishersFirst = <T extends { status: string }>(results: T[]) => [...results.filter((r) => r.status !== 'dnf'), ...results.filter((r) => r.status === 'dnf')]

/**
 * Gives each driver their final position.
 * The results on track can be corrected afterwards. Whoever is gone is left out, and whoever is new comes right after the driver
 * who was ahead of them on track. So there is always an order that makes sense, also before a steward has looked at it again.
 */
export function applyOrder(results: TrackResult[], rows: OrderRow[]): Map<number, number> {
  const track = [...results].sort(byPosition)
  const places = new Map(rows.map((r) => [r.driverId, r.place]))
  const ordered = track.filter((r) => places.has(r.driverId)).sort((a, b) => places.get(a.driverId)! - places.get(b.driverId)!)
  track.forEach((result, index) => {
    if (!places.has(result.driverId)) ordered.splice(index === 0 ? 0 : ordered.indexOf(track[index - 1]) + 1, 0, result)
  })
  // Some old races have an unknown position in between, which stays that way.
  return new Map(finishersFirst(ordered).map((r, index) => [r.driverId, track[index].position]))
}

/** Whether the results on track are different from when the stewards made their order. */
export function isOutdated(results: TrackResult[], rows: OrderRow[]) {
  const old = new Map(rows.map((r) => [r.driverId, r]))
  return results.length !== rows.length || results.some((r) => old.get(r.driverId)?.trackPosition !== r.position || old.get(r.driverId)?.trackStatus !== r.status)
}

/** Why this can't be the order of these results, or null when it can. */
export function findOrderError(results: TrackResult[], order: number[]): string | null {
  const status = new Map(results.map((r) => [r.driverId, r.status]))
  if (order.length !== results.length || new Set(order).size !== order.length || order.some((id) => !status.has(id))) return 'The order needs every driver of the race once.'
  const firstOut = order.findIndex((id) => status.get(id) === 'dnf')
  if (firstOut >= 0 && order.slice(firstOut).some((id) => status.get(id) !== 'dnf')) return "A driver who finished can't be behind one who did not."
  return null
}

/**
 * Moves drivers down by the positions that they dropped, or up again when that is negative. Only a suggestion: with more than
 * one penalty it depends on which one goes first. Whoever did not finish stays where they are.
 * @param current In the order as it is now.
 */
export function suggestOrder(current: { driverId: number; status: string }[], dropped: Map<number, number>): number[] {
  const all = finishersFirst(current)
  const finished = all.filter((r) => r.status !== 'dnf').map((r) => r.driverId)
  const out = all.filter((r) => r.status === 'dnf').map((r) => r.driverId)
  const move = (driverId: number) => {
    const from = finished.indexOf(driverId)
    finished.splice(from, 1)
    finished.splice(Math.max(0, from + dropped.get(driverId)!), 0, driverId)
  }
  const moving = finished.filter((id) => dropped.get(id))
  // Whoever is closest to where they are going moves first, so they don't push each other away.
  moving.filter((id) => dropped.get(id)! > 0).reverse().forEach(move)
  moving.filter((id) => dropped.get(id)! < 0).forEach(move)
  return [...finished, ...out]
}
