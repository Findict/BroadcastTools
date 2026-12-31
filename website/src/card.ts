import type { Career } from '../shared/standings'
import { logoUrl } from './api'
import { getFacts, getTools, GOLD_LINE, HEAVY, medal, MEDALS, TEXT } from './drawing'
import { flagUrl } from './flags'
import { seasonName } from './format'
import { league } from './store'
import streaksUrl from './streaks.webp'

/*
 * Draws the info card of the broadcast (SsrDriverCard.razor) as a picture, so it can be saved and shared.
 * All sizes are in rem, just like there.
 */

const REM = 32
const WIDTH = 36
const SIDE = 1.75
/** Where the slanted edge of the glass is on the left, and how much higher it is on the right. */
const EDGE = 13.8
const SLANT = 3.5

const CHIPS: Record<string, [string, string, string]> = {
  gold: ['#a86f0c', '#e2a92c', '#b67a12'],
  silver: ['#626c73', '#a5b0b6', '#717b82'],
  bronze: ['#7a4219', '#c98047', '#8a4c20'],
  none: ['#1f7f6c', '#3fae95', '#3fae95'],
}

async function loadPicture(url: string): Promise<HTMLImageElement | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    let content = await response.blob()
    // Without a size in the file, some browsers can't draw a flag.
    if (content.type.includes('svg')) content = new Blob([(await content.text()).replace('<svg ', '<svg width="640" height="480" ')], { type: 'image/svg+xml' })
    const image = new Image()
    const address = URL.createObjectURL(content)
    image.src = address
    await image.decode().finally(() => URL.revokeObjectURL(address))
    return image
  } catch {
    // A card without its logo is better than no card.
    return null
  }
}

export async function drawCard(career: Career): Promise<HTMLCanvasElement> {
  const { driver, results } = career
  const latest = career.seasons.find((s) => s.standing !== null)
  const team = latest?.standing?.team ?? null
  const number = latest?.standing?.entry.driverNumber ?? null
  // Only how the current season goes: an old one says little about today.
  const current = latest?.view.season.id === league.value!.seasons[0]?.season.id ? latest : undefined
  const raced = current && current.results.length > 0 ? current : undefined
  const logo = team?.logoId ? league.value!.logos.get(team.logoId) : undefined
  const flag = driver.flagCode ? flagUrl(driver.flagCode) : undefined

  const letters = `${driver.name}${driver.nickname ?? ''}${team?.name ?? ''}`
  const [streaks, logoImage, flagImage] = await Promise.all([
    loadPicture(streaksUrl),
    logo ? loadPicture(logoUrl(logo.version)) : null,
    flag ? loadPicture(flag) : null,
    document.fonts.load(`italic 800 40px ${HEAVY}`, letters),
    ...[400, 600].map((weight) => document.fonts.load(`${weight} 40px ${TEXT}`, letters)),
  ])

  const facts = getFacts(career, league.value!)
  const seasons = career.seasons.filter((s) => s.results.length > 0).length

  // From the edge of the glass down.
  const seasonTop = EDGE + 0.9
  const factsTop = raced ? seasonTop + 4.6 : seasonTop
  const factsHeight = facts.length === 0 ? 0 : facts.some((f) => f.detail) ? 9.4 : 6.6
  const racesTop = factsTop + factsHeight
  const height = results.length > 0 ? racesTop + 3.5 : EDGE + 6.6

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * REM
  canvas.height = Math.round(height * REM)
  const c = canvas.getContext('2d')!
  c.scale(REM, REM)
  c.imageSmoothingQuality = 'high'

  const { font, heavy, shadow, noShadow, polygon, gradient, metal, fit, flagCorner, glass, tile } = getTools(c, REM)
  const line = (y: number) => {
    c.fillStyle = 'rgb(255 255 255 / 0.25)'
    c.fillRect(SIDE, y, WIDTH - 2 * SIDE, 0.05)
  }

  // The card itself, with round corners.
  c.beginPath()
  c.roundRect(0, 0, WIDTH, height, 1)
  c.clip()
  c.fillStyle = '#0c1a20'
  c.fillRect(0, 0, WIDTH, height)
  if (streaks) c.drawImage(streaks, 0, 0, WIDTH, (WIDTH * streaks.naturalHeight) / streaks.naturalWidth)

  // A dark tint behind the text.
  c.fillStyle = gradient(0, 0, WIDTH, 4, [[0, 'rgb(7 20 26 / 0.75)'], [0.6, 'rgb(7 20 26 / 0.3)'], [1, 'rgb(7 20 26 / 0)']])
  polygon([0, 0], [WIDTH, 0], [WIDTH, EDGE - SLANT], [0, EDGE])
  c.fill()

  glass(WIDTH, height, EDGE, SLANT, 0.2)
  if (flagImage) flagCorner(flagImage, WIDTH, 1)

  c.textBaseline = 'alphabetic'

  // Who it is.
  c.fillStyle = 'white'
  shadow(0.2, 0.75, 0.06)
  fit(driver.name, 4.4, WIDTH - 2 * SIDE - (flagImage ? 7.4 : 0), heavy)
  c.fillText(driver.name, SIDE, 4.7)
  if (driver.nickname) {
    const text = `“${driver.nickname}”`
    c.fillStyle = '#dcf48c'
    fit(text, 1.8, WIDTH - 2 * SIDE - 8, (size) => font(size, TEXT, 'italic 400'))
    c.fillText(text, SIDE, 6.8)
  }

  // Their team, and the number on the other side.
  const teamTop = driver.nickname ? 7.9 : 7
  let teamLeft = SIDE
  if (team && logoImage) {
    shadow(0.2, 0.5, 0.06)
    tile(logoImage, team.color, SIDE, teamTop, 3.25)
    teamLeft += 4.15
  }
  if (latest) {
    const text = team?.name ?? 'Reserve driver'
    shadow(0.2, 0.75, 0.06)
    c.fillStyle = 'white'
    fit(text, 1.9, WIDTH - SIDE - 8 - teamLeft, font)
    c.fillText(text, teamLeft, teamTop + 2.25)
  }
  if (number !== null) {
    heavy(5)
    shadow(0.15, 0.6, 0.12)
    c.textAlign = 'right'
    const bottom = EDGE - SLANT - 0.25
    c.fillStyle = gradient(0, bottom - 3.6, 0, bottom, [[0.2, 'white'], [0.75, '#f3cf6b'], [1, '#c98a17']])
    c.fillText(String(number), WIDTH - SIDE, bottom)
    c.textAlign = 'left'
  }
  noShadow()

  if (results.length === 0) {
    c.fillStyle = 'white'
    font(2.1)
    const title = current?.view.season.title.replace(/\bSeason\s+\d+\s*$/i, '').trim()
    c.fillText(title ? `Joining ${title}` : 'Hasn\'t raced yet', SIDE, EDGE + 3)
    if (title) c.fillText('for the first time', SIDE, EDGE + 5.4)
  }

  // How the season goes: the position and the points, joined together.
  if (raced) {
    const { position, points } = raced.standing!
    c.fillStyle = 'white'
    font(1.75)
    c.fillText(['running', 'incomplete'].includes(raced.view.status) ? 'Current season' : seasonName(raced.view.season), SIDE, seasonTop + 2.05)

    heavy(2.6)
    const texts = [String(position), String(points)]
    const widths = texts.map((text) => Math.max(3.4, c.measureText(text).width + 1.9))
    let left = WIDTH - SIDE - 0.3 - widths[0] - widths[1]
    c.save()
    c.beginPath()
    // Slanted, like everything else on the card.
    c.transform(1, 0, -0.2, 1, 0.2 * (seasonTop + 1.5), 0)
    c.roundRect(left, seasonTop, widths[0] + widths[1], 3, 0.3)
    c.clip()
    texts.forEach((text, i) => {
      c.fillStyle = i === 0 ? metal(left, seasonTop, widths[0], CHIPS[medal(position)]) : 'rgb(255 255 255 / 0.14)'
      c.fillRect(left, seasonTop, widths[i], 3)
      c.save()
      c.transform(1, 0, 0.2, 1, -0.2 * (seasonTop + 1.5), 0)
      c.fillStyle = 'white'
      c.textAlign = 'center'
      shadow(0.1, 0.6, 0.06)
      c.fillText(text, left + widths[i] / 2 - 0.1, seasonTop + 2.42)
      c.restore()
      left += widths[i]
    })
    c.restore()
    if (results.length > 0) line(factsTop - 0.75)
  }

  // The highlights.
  const column = (WIDTH - 2 * SIDE + 1.25) / Math.max(facts.length, 1)
  facts.forEach((fact, i) => {
    const left = SIDE + i * column
    const room = column - 1.25
    c.fillStyle = '#b7ead9'
    fit(fact.label, 1.4, room, font)
    c.fillText(fact.label, left, factsTop + 1.35)
    fit(fact.value, fact.value.length > 4 ? 2.6 : 4.2, room, heavy)
    const colors = MEDALS[fact.look ?? '']
    c.fillStyle = colors ? metal(left, factsTop, c.measureText(fact.value).width, colors) : 'white'
    c.fillText(fact.value, left, factsTop + 5.1)
    if (fact.detail) {
      c.fillStyle = 'white'
      font(1.15)
      wrap(c, fact.detail, room).forEach((text, row) => c.fillText(text, left, factsTop + 6.9 + row * 1.35, room))
    }
  })

  if (results.length > 0) {
    if (facts.length > 0 || raced) line(racesTop)
    c.fillStyle = 'white'
    font(1.8, TEXT, '600')
    const count = String(results.length)
    const width = c.measureText(count).width
    c.fillText(count, SIDE, racesTop + 2.15)
    font(1.45)
    c.fillText(results.length === 1 ? 'race' : 'races', SIDE + width + 0.4, racesTop + 2.15)
    c.textAlign = 'right'
    if (seasons > 1) c.fillText(`In ${seasons} seasons`, WIDTH - SIDE, racesTop + 2.15)
    c.textAlign = 'left'
  }

  // The golden border goes over everything.
  c.strokeStyle = gradient(0, 0, WIDTH, height * 0.6, GOLD_LINE)
  c.lineWidth = 0.44
  c.beginPath()
  c.roundRect(0, 0, WIDTH, height, 1)
  c.stroke()

  return canvas
}

/** In at most two lines. A text that is still too long becomes narrower. */
function wrap(c: CanvasRenderingContext2D, text: string, room: number) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim()
    if (lines.length === 2 || lines[0] === '' || c.measureText(longer).width <= room) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
