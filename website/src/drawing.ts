import type { Career, League } from '../shared/standings'
import { seasonName } from './format'

/*
 * The style of the info cards of the broadcast (SsrDriverCard.razor) on a canvas.
 * For the driver cards of the site (card.ts) and the pictures of links (scripts/pictures.ts), so this may not need a browser.
 */

export const TEXT = "Barlow, 'Barlow Ext', sans-serif"
export const HEAVY = "'Barlow Condensed', 'Barlow Condensed Ext', sans-serif"

type Metal = [string, string, string]
type Stops = [number, string][]

export const MEDALS: Record<string, Metal> = {
  gold: ['#c98a17', '#ffd964', '#d79a22'],
  silver: ['#8f979c', '#f2f5f6', '#a3abb0'],
  bronze: ['#9a5a2b', '#efb07c', '#a8642f'],
}
export const GOLD_LINE: Stops = [[0, '#8f5f14'], [0.14, '#e0aa35'], [0.22, '#fff3bd'], [0.3, '#e3ae3a'], [0.48, '#a87219'], [0.62, '#efc255'], [0.7, '#fffbe2'], [0.78, '#e0a935'], [1, '#8f5f14']]

export const medal = (position: number) => ['gold', 'silver', 'bronze'][position - 1] ?? 'none'

export interface Fact {
  label: string
  value: string
  detail?: string
  look?: string
}

/** The most impressive first, with the same rules as in the broadcast (DriverCardViewModel.cs). */
export function getFacts(career: Career, league: League): Fact[] {
  const { titles, wins, podiums, bestResult: best, bestSeason, fastestLaps, results, debut } = career
  const season = (id: number) => seasonName(league.getSeason(id)!.season)
  const several = (n: number, one: string, many = `${one}s`): Fact => ({ label: n === 1 ? one : many, value: String(n) })
  const place = bestSeason?.standing?.position ?? 0
  const pointsFinishes = results.filter((r) => r.status !== 'dnf' && r.points > 0).length

  const facts: (Fact | null)[] = [
    titles > 0 ? { ...several(titles, 'Championship'), look: 'gold' } : null,
    wins > 0 ? several(wins, 'Win') : best && { label: 'Best finish', value: `P${best.position}`, detail: `${best.race.title}, ${season(best.race.seasonId)}`, look: medal(best.position) },
    podiums > 0 ? several(podiums, 'Podium') : null,
    titles === 0 && place > 0 && place <= 5 ? { label: 'Best season', value: `P${place}`, detail: seasonName(bestSeason!.view.season), look: medal(place) } : null,
    fastestLaps > 0 ? several(fastestLaps, 'Fastest lap') : null,
    pointsFinishes > 0 ? several(pointsFinishes, 'Points finish', 'Points finishes') : null,
    results.length > 1 && debut ? { label: 'Debut', value: season(debut.race.seasonId), detail: debut.race.title } : null,
  ]
  return facts.filter((f) => f !== null).slice(0, 3)
}

/** @param unit How many pixels one unit of the drawing is. Shadows don't follow the scale of the canvas. */
export function getTools(c: CanvasRenderingContext2D, unit = 1) {
  const font = (size: number, family = TEXT, style = '400') => void (c.font = `${style} ${size}px ${family}`)
  const heavy = (size: number) => font(size, HEAVY, 'italic 800')
  const gradient = (x0: number, y0: number, x1: number, y1: number, stops: Stops) => {
    const result = c.createLinearGradient(x0, y0, x1, y1)
    for (const [offset, color] of stops) result.addColorStop(offset, color)
    return result
  }
  const polygon = (...points: [number, number][]) => {
    c.beginPath()
    points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
    c.closePath()
  }
  return {
    font,
    heavy,
    gradient,
    polygon,
    shadow(blur: number, alpha: number, y: number) {
      c.shadowColor = `rgb(0 0 0 / ${alpha})`
      c.shadowBlur = blur * unit
      c.shadowOffsetY = y * unit
    },
    noShadow: () => void (c.shadowColor = 'transparent'),
    metal: (x: number, y: number, width: number, colors: Metal) => gradient(x, y, x + width, y, [[0, colors[0]], [0.55, colors[1]], [1, colors[2]]]),
    /** Makes text smaller until it fits. */
    fit(text: string, size: number, room: number, set: (size: number) => void) {
      set(size)
      const width = c.measureText(text).width
      if (width > room) set((size * room) / width)
    },
    /** The flag fills the corner at the top right, with a golden line around it. */
    flagCorner(flag: CanvasImageSource, right: number, size: number) {
      const left = right - 8.2 * size
      const at = (x: number, y: number): [number, number] => [left + x * size, y * size]
      c.fillStyle = gradient(left, 0, right, 5.7 * size, [[0, '#a87219'], [0.45, '#fff3bd'], [1, '#e0aa35']])
      polygon(at(0.7, 0), at(8.2, 0), at(8.2, 5.2), at(0, 5.7))
      c.fill()
      c.save()
      polygon(at(0.93, 0), at(8.2, 0), at(8.2, 4.99), at(0.27, 5.47))
      c.clip()
      c.drawImage(flag, left, ((5.7 - 8.2 * 0.75) / 2) * size, 8.2 * size, 8.2 * 0.75 * size)
      c.restore()
    },
    /** The dark glass at the bottom, with a bright line along its slanted edge. */
    glass(width: number, height: number, edge: number, slant: number, line: number) {
      c.fillStyle = gradient(0, edge - slant, 0, height, [[0, 'rgb(7 18 25 / 0.82)'], [1, 'rgb(7 18 25 / 0.7)']])
      polygon([0, edge], [width, edge - slant], [width, height], [0, height])
      c.fill()
      c.fillStyle = gradient(0, 0, width, 0, [[0, '#4fc3a5'], [0.7, '#dcf48c'], [1, 'white']])
      polygon([0, edge], [width, edge - slant], [width, edge - slant + line], [0, edge + line])
      c.fill()
    },
    /** A logo on the color of its team. */
    tile(logo: CanvasImageSource & { width: number; height: number }, color: string | null, x: number, y: number, size: number) {
      c.fillStyle = color ?? 'black'
      c.beginPath()
      c.roundRect(x, y, size, size, size * (0.4 / 3.25))
      c.fill()
      c.shadowColor = 'transparent'
      const scale = (size * 0.8) / Math.max(logo.width, logo.height)
      const [w, h] = [logo.width * scale, logo.height * scale]
      c.drawImage(logo, x + (size - w) / 2, y + (size - h) / 2, w, h)
    },
  }
}
