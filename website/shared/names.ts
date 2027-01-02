import type { Season } from './league'

/** "Season 9" of "Grand Prix Classics Season 9", or the whole title when it has no such thing. */
export const seasonName = (season: Pick<Season, 'title'>) => /\bSeason\s+\d+\s*$/i.exec(season.title)?.[0].trim() ?? season.title

/** "1 race", "2 races" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const ordinal = (n: number) => {
  const ending = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${ending}`
}
