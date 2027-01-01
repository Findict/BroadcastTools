import type { ArticleSummary } from '../shared/articles'
import type { Race, ReportSummary } from '../shared/league'
import type { Career, League, ScoredResult, SeasonView } from '../shared/standings'
import { getFacts, getTools, GOLD_LINE, medal, MEDALS, type Fact } from './drawing'
import { formatDate, formatDay, formatLeagueTime, formatPeriod, ordinal, plural, seasonName } from './format'

/*
 * The pictures that Discord and others show for a link.
 * Drawn for every page when the site is built (scripts/pictures.ts), and in the browser for something that was just published (preview.ts).
 */

/** What Discord and others ask for. */
export const PICTURE_WIDTH = 1200
export const PICTURE_HEIGHT = 630

/** What is on the picture of a link. */
export type Subject =
  | { type: 'site' }
  | { type: 'driver'; career: Career }
  | { type: 'race'; view: SeasonView; race: Race }
  /** Also an investigation, for the drivers in it. With a driver, it is what the report means for that one. */
  | { type: 'report'; view: SeasonView; race: Race; report: ReportSummary; driverId?: number }
  /** How one driver did, with the standings after it. Only for that driver. */
  | { type: 'result'; view: SeasonView; race: Race; result: ScoredResult }
  | { type: 'season'; view: SeasonView }
  | { type: 'article'; article: ArticleSummary }

const [WIDTH, HEIGHT] = [PICTURE_WIDTH, PICTURE_HEIGHT]
const SIDE = 64
const BORDER = 12
const ROOM = WIDTH - 2 * SIDE
const LABEL = '#b7ead9'
const LIME = '#dcf48c'

type Picture = CanvasImageSource & { width: number; height: number }

/** Where the pictures come from, which is different in a browser. Without one of them there is still something to show. */
export interface Files {
  createCanvas(width: number, height: number): HTMLCanvasElement
  streaks(): Promise<Picture | null>
  /** The logo of the site, when it has no other one. */
  siteLogo(): Promise<Picture | null>
  flag(code: string): Promise<Picture | null>
  /** A file of the API, such as "/api/logos/ab12". */
  upload(path: string): Promise<Picture | null>
}

/** Makes the pictures of links, in the style of the broadcast. The fonts have to be there already. */
export function createPainter(league: League | undefined, files: Files) {
  const getLogo = async (id: number | null | undefined) => {
    const logo = id ? league?.logos.get(id) : undefined
    return logo ? files.upload(`/api/logos/${logo.version}`) : null
  }
  const getSiteLogo = async () => (await getLogo(league?.data.site.logoId)) ?? files.siteLogo()
  const getFlag = async (code: string | null | undefined) => (code ? files.flag(code) : null)

  return async function draw(subject: Subject): Promise<HTMLCanvasElement> {
    const canvas = files.createCanvas(WIDTH, HEIGHT)
    const c = canvas.getContext('2d')!
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    const tools = getTools(c)
    const { font, heavy, gradient, metal, fit, shadow, noShadow } = tools

    const cover = (image: Picture, top = 0.5) => {
      const scale = Math.max(WIDTH / image.width, HEIGHT / image.height)
      const [w, h] = [image.width * scale, image.height * scale]
      c.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) * top, w, h)
    }
    const background = async () => {
      c.fillStyle = '#0c1a20'
      c.fillRect(0, 0, WIDTH, HEIGHT)
      const streaks = await files.streaks()
      if (streaks) cover(streaks, 0)
    }
    /** The logo of the site is round. */
    const siteLogo = async (x: number, y: number, size: number) => {
      const logo = await getSiteLogo()
      if (!logo) return
      c.save()
      c.beginPath()
      c.arc(x + size / 2, y + size / 2, size / 2, 0, 2 * Math.PI)
      c.clip()
      c.drawImage(logo, x, y, size, size)
      c.restore()
    }
    const write = (text: string, x: number, y: number, size: number, room: number, color: string | CanvasGradient, set = font as (size: number) => void) => {
      fit(text, size, room, set)
      c.fillStyle = color
      c.fillText(text, x, y)
      return c.measureText(text).width
    }
    /** Like those on the site: an exclamation mark and a text. With the same baseline as a text of this size. */
    const pill = (text: string, x: number, y: number, size: number, room: number, isPenalty: boolean) => {
      const width = (s: number) => {
        semibold(s)
        return c.measureText(text).width + 1.9 * s
      }
      const s = Math.min(size, (size * room) / width(size))
      const w = width(s)
      const [height, middle] = [s * 1.3, y - s * 0.35]
      c.fillStyle = isPenalty ? '#c9342a' : '#f4cf6d'
      c.beginPath()
      c.roundRect(x, middle - height / 2, w, height, height / 2)
      c.fill()
      noShadow()
      const color = isPenalty ? 'white' : '#2e2003'
      const at = x + s * 0.75
      c.strokeStyle = c.fillStyle = color
      c.lineWidth = s * 0.1
      c.lineCap = 'round'
      c.beginPath()
      c.arc(at, middle, s * 0.38, 0, 2 * Math.PI)
      c.moveTo(at, middle - s * 0.18)
      c.lineTo(at, middle + s * 0.04)
      c.stroke()
      c.beginPath()
      c.arc(at, middle + s * 0.2, s * 0.06, 0, 2 * Math.PI)
      c.fill()
      c.fillText(text, x + s * 1.4, y)
    }
    const semibold = (size: number) => font(size, undefined, '600')
    /** Next to each other in the glass, over the whole width. */
    const facts = (items: Fact[], size: number) => {
      noShadow()
      const column = (ROOM + 36) / Math.max(items.length, 3)
      items.forEach(({ label, value, look }, i) => {
        const x = SIDE + i * column
        write(label, x, 484, 34, column - 36, LABEL)
        const colors = MEDALS[look ?? '']
        fit(value, size, column - 36, heavy)
        write(value, x, 574, size, column - 36, colors ? metal(x, 0, c.measureText(value).width, colors) : 'white', heavy)
      })
    }

    if (subject.type !== 'article') await background()

    if (subject.type === 'site') {
      tools.glass(WIDTH, HEIGHT, 560, 76, 8)
      await siteLogo(76, 116, 340)
      shadow(12, 0.55, 5)
      write('Grand Prix', 468, 270, 164, WIDTH - SIDE - 468, 'white', heavy)
      write('Classics', 468, 424, 164, WIDTH - SIDE - 468, 'white', heavy)
    }

    if (subject.type === 'driver') {
      const { career } = subject
      const { driver, results } = career
      const latest = career.seasons.find((s) => s.standing !== null)
      const team = latest?.standing?.team
      const number = latest?.standing?.entry.driverNumber
      const [flag, logo] = await Promise.all([getFlag(driver.flagCode), getLogo(team?.logoId)])

      tint()
      tools.glass(WIDTH, HEIGHT, 420, 75, 8)
      if (flag) tools.flagCorner(flag, WIDTH, 40)

      shadow(8, 0.7, 3)
      write(driver.name, SIDE, 160, 132, ROOM - (flag ? 290 : 0), 'white', heavy)
      if (driver.nickname) write(`“${driver.nickname}”`, SIDE, 225, 50, ROOM - (flag ? 290 : 0), LIME, (size) => font(size, undefined, 'italic 400'))
      if (latest) {
        const top = driver.nickname ? 262 : 222
        let x = SIDE
        if (team && logo) {
          tools.tile(logo, team.color, x, top, 96)
          x += 122
        }
        shadow(8, 0.7, 3)
        write(team?.name ?? 'Reserve driver', x, top + 43, 46, 900 - x, 'white', semibold)
        write(seasonName(latest.view.season), x, top + 86, 34, 900 - x, LABEL)
      }
      if (number != null) {
        c.textAlign = 'right'
        write(String(number), WIDTH - SIDE, 328, 124, 260, gradient(0, 238, 0, 328, [[0.2, 'white'], [0.75, '#f3cf6b'], [1, '#c98a17']]), heavy)
        c.textAlign = 'left'
      }
      noShadow()
      if (results.length > 0) facts([...getFacts(career, league!), { label: results.length === 1 ? 'Race' : 'Races', value: String(results.length) }], 100)
      else write(latest && ['running', 'upcoming'].includes(latest.view.status) ? `New in ${seasonName(latest.view.season)}` : 'Hasn’t raced yet', SIDE, 550, 76, ROOM, 'white', heavy)
    }

    if (subject.type === 'race') {
      const { race, view } = subject
      const flag = await getFlag(race.flagCode)
      const podium = league!.getResults(race.id).filter((r) => r.position <= 3 && !r.isDisqualified)

      tint()
      tools.glass(WIDTH, HEIGHT, 420, 75, 8)
      if (flag) tools.flagCorner(flag, WIDTH, 40)

      shadow(8, 0.7, 3)
      // Most races are a "… Grand Prix", which is too long for one line.
      const [, first, last] = /^(.+) (Grand Prix|Sprint)$/.exec(race.title) ?? [null, race.title, null]
      write(first, SIDE, last ? 154 : 200, 126, ROOM - 290, 'white', heavy)
      if (last) write(last, SIDE, 268, 126, ROOM, 'white', heavy)
      write(when(race, view, podium.length > 0), SIDE, 336, 40, 880, LABEL, semibold)
      noShadow()

      const column = (ROOM + 30) / 3
      for (const [i, result] of podium.slice(0, 3).entries()) {
        const x = SIDE + i * column
        const width = write(String(result.position), x, 568, 124, 100, 'white', heavy)
        write(String(result.position), x, 568, 124, 100, metal(x, 0, width, MEDALS[medal(result.position)]), heavy)
        const room = column - 30 - width - 22
        write(league!.drivers.get(result.driverId)!.name, x + width + 22, 520, 44, room, 'white', semibold)
        write((result.teamId && league!.teams.get(result.teamId)?.name) || 'Reserve driver', x + width + 22, 565, 32, room, LABEL)
      }
      if (podium.length === 0) {
        write(race.startTime ? formatDay(race.startTime) : 'No date yet', SIDE, 520, 82, ROOM, 'white', heavy)
        write([race.startTime && formatLeagueTime(race.startTime), race.laps && plural(race.laps, 'lap')].filter(Boolean).join('  ·  '), SIDE, 578, 40, ROOM, LABEL)
      }
    }

    if (subject.type === 'report') {
      const { race, view, report } = subject
      const flag = await getFlag(race.flagCode)

      tint()
      tools.glass(WIDTH, HEIGHT, 345, 62, 8)
      if (flag) tools.flagCorner(flag, WIDTH, 40)
      shadow(8, 0.7, 3)
      write(race.title, SIDE, 98, 68, ROOM - 290, 'white', heavy)
      // What it is about, so the largest of all.
      const own = report.drivers.find((d) => d.driverId === subject.driverId)
      const punished = report.drivers.filter((d) => d.penalty !== null)
      const [text, isPenalty] = own?.penalty ? [own.penalty, true] : punished.length === 0 ? ['No Further Action', false] : own ? ['Investigation Concluded', false] : ['Penalty', true]
      if (report.isDraft || isPenalty) pill(report.isDraft ? 'Under investigation' : text, SIDE, 200, 84, ROOM - 290, !report.isDraft)
      else write(text, SIDE, 200, 100, ROOM - 290, 'white', heavy)
      shadow(8, 0.7, 3)
      write(when(race, view, true), SIDE, 274, 38, ROOM - 290, LABEL, semibold)
      noShadow()

      // Everyone who was involved, or for everyone else only those who got a penalty. Names fit in columns, but a penalty needs the width.
      const hasPenalties = !own && !report.isDraft && punished.length > 0
      const drivers = hasPenalties ? punished : report.drivers
      const columns = !hasPenalties && drivers.length > 4 ? 2 : 1
      const rows = Math.min(Math.ceil(drivers.length / columns), 4)
      const rest = drivers.length - columns * rows
      const lines = rest > 0 ? rows + 1 : rows
      const [size, step] = lines <= 2 && columns === 1 ? [64, 92] : lines <= 3 ? [54, 70] : lines === 4 ? [46, 56] : [40, 48]
      const width = (ROOM + 36) / columns
      const top = 482 + size * 0.35 - ((lines - 1) * step) / 2
      if (rest > 0) write(`+${rest} more...`, SIDE, top + rows * step, size * 0.85, ROOM, LABEL)
      for (const [i, { driverId, penalty }] of drivers.slice(0, columns * rows).entries()) {
        const left = SIDE + Math.floor(i / rows) * width
        const right = left + width - 36
        const y = top + (i % rows) * step
        const driver = league!.drivers.get(driverId)!
        const flag = await getFlag(driver.flagCode)
        const height = size * 0.72
        if (flag) c.drawImage(flag, left, y - height, (height * 4) / 3, height)
        const x = left + (height * 4) / 3 + 24
        const end = x + write(driver.name, x, y, size, (hasPenalties ? left + width * 0.55 : right) - x, 'white', semibold) + 28
        if (hasPenalties) pill(penalty!, end, y, size * 0.72, right - end, true)
      }
    }

    if (subject.type === 'result') {
      const { race, view, result } = subject
      const driver = league!.drivers.get(result.driverId)!
      const flag = await getFlag(race.flagCode)

      tint()
      tools.glass(WIDTH, HEIGHT, 345, 62, 8)
      if (flag) tools.flagCorner(flag, WIDTH, 40)
      shadow(8, 0.7, 3)
      write(driver.name, SIDE, 94, 48, 700, LIME, semibold)
      write(race.title, SIDE, 200, 116, ROOM - 290, 'white', heavy)
      write(when(race, view, true), SIDE, 260, 40, ROOM - 290, LABEL, semibold)
      noShadow()

      const isClassified = !result.isDisqualified && result.status === 'finished'
      const place = result.isDisqualified ? 'DSQ' : result.status === 'dnf' ? 'DNF' : ordinal(result.position)
      const colors = isClassified ? MEDALS[medal(result.position)] : undefined
      write('Your result', SIDE, 408, 34, 340, LABEL)
      fit(place, 150, 340, heavy)
      write(place, SIDE, 536, 150, 340, colors ? metal(SIDE, 0, c.measureText(place).width, colors) : 'white', heavy)
      write(plural(result.points, 'point'), SIDE, 586, 38, 340, 'white', semibold)

      // The standings around this driver, as all of them don't fit.
      const at = view.drivers.findIndex((d) => d.driver.id === driver.id)
      const rows = 5
      const start = Math.max(0, Math.min(at - 2, view.drivers.length - rows))
      const [left, right] = [470, WIDTH - SIDE]
      write('Championship', left, 376, 34, right - left, LABEL)
      view.drivers.slice(start, start + rows).forEach((standing, i) => {
        const isOwn = standing.driver.id === driver.id
        const y = 424 + i * 42
        if (isOwn) {
          c.fillStyle = 'rgb(220 244 140 / 0.16)'
          c.beginPath()
          c.roundRect(left - 16, y - 32, right - left + 32, 42, 8)
          c.fill()
        }
        const color = isOwn ? LIME : 'white'
        const set = isOwn ? semibold : undefined
        write(String(standing.position), left, y, 34, 60, color, set)
        write(standing.driver.name, left + 72, y, 34, 400, color, set)
        c.textAlign = 'right'
        write(String(standing.points), right, y, 34, 120, color, semibold)
        c.textAlign = 'left'
      })
    }

    if (subject.type === 'season') {
      const { view } = subject
      const name = seasonName(view.season)
      const series = view.season.title.slice(0, -name.length).trim()
      const [champion] = view.racesDone > 0 ? view.drivers : []
      const best = view.racesDone > 0 && view.teams[0]?.points > 0 ? view.teams[0] : undefined
      const [logo, ...flags] = await Promise.all([getLogo(view.season.logoId), ...view.races.map((race) => getFlag(race.flagCode))])

      tint()
      tools.glass(WIDTH, HEIGHT, 430, 60, 8)
      shadow(8, 0.7, 3)
      if (logo) {
        const scale = Math.min(250 / logo.width, 200 / logo.height)
        c.drawImage(logo, WIDTH - SIDE - logo.width * scale, 48, logo.width * scale, logo.height * scale)
      }
      const room = ROOM - (logo ? 290 : 0)
      if (series) write(series, SIDE, 98, 48, room, LIME, semibold)
      write(name, SIDE, series ? 226 : 180, 150, room, 'white', heavy)
      write([view.races.length > 0 && plural(view.races.length, 'race'), view.firstDate && formatPeriod(view)].filter(Boolean).join('  ·  ') || 'The calendar is not known yet', SIDE, 286, 40, room, LABEL, semibold)

      // The calendar at a glance. The flags become smaller when there are a lot of them.
      const shown = flags.filter((f) => f !== null)
      const width = Math.min(72, (ROOM + 12) / Math.max(shown.length, 1) - 12)
      shown.forEach((flag, i) => {
        c.save()
        c.beginPath()
        c.roundRect(SIDE + i * (width + 12), 312, width, width * 0.75, 6)
        c.clip()
        noShadow()
        c.drawImage(flag, SIDE + i * (width + 12), 312, width, width * 0.75)
        c.restore()
      })

      const short = (race: Race) => race.title.replace(/ Grand Prix$/, ' GP')
      const next = view.nextRace
      const isFinished = view.status === 'finished'
      const items: (Fact | false | undefined)[] = [
        champion && { label: isFinished ? 'Champion' : 'Leader', value: champion.driver.name, look: 'gold' },
        best && { label: isFinished ? 'Best team' : 'Leading team', value: best.team.name },
        !isFinished && next !== null && { label: champion ? 'Next race' : 'First race', value: short(next) },
        !isFinished && next !== null && !champion && { label: 'Date', value: formatDate(next.startTime!) },
        (isFinished || !champion) && view.drivers.length > 0 && { label: 'Drivers', value: String(view.drivers.length) },
      ]
      facts(items.filter((f) => !!f), 76)
    }

    if (subject.type === 'article') {
      const { article } = subject
      const author = article.authorDriverId === null ? undefined : league!.drivers.get(article.authorDriverId)
      const [picture, flag] = await Promise.all([article.pictureVersion ? files.upload(`/api/pictures/${article.pictureVersion}`) : null, getFlag(author?.flagCode)])
      if (picture) cover(picture)
      else {
        await background()
        await siteLogo(SIDE, 52, 190)
      }
      // Dark behind the text, whatever is on the picture.
      c.fillStyle = gradient(0, 170, 0, HEIGHT, [[0, 'rgb(5 14 19 / 0)'], [0.5, 'rgb(5 14 19 / 0.62)'], [1, 'rgb(5 14 19 / 0.94)']])
      c.fillRect(0, 0, WIDTH, HEIGHT)

      let size = 104
      let lines: string[] = []
      do {
        size -= 6
        heavy(size)
        lines = wrap(article.title)
      } while (size > 56 && (lines.length > 3 || (lines.length === 3 && size > 80)))
      if (lines.length > 3) lines = [...lines.slice(0, 2), `${lines[2].slice(0, 60)}…`]

      shadow(10, 0.8, 3)
      const bottom = 500
      lines.forEach((line, i) => write(line, SIDE, bottom - (lines.length - 1 - i) * size * 1.05, size, ROOM, 'white', heavy))
      c.fillStyle = gradient(SIDE, 0, SIDE + 260, 0, [[0, '#4fc3a5'], [1, LIME]])
      noShadow()
      c.fillRect(SIDE, 533, 260, 6)
      shadow(6, 0.8, 2)
      let x = SIDE
      if (author) {
        x += write(`By ${author.name}`, x, 584, 38, 700, 'white', semibold) + 18
        if (flag) {
          noShadow()
          c.drawImage(flag, x, 555, 44, 33)
          x += 44 + 18
        }
      }
      if (article.publishedAt !== null) {
        shadow(6, 0.8, 2)
        const date = formatDate(new Date(article.publishedAt * 1000).toISOString().slice(0, 19).replace('T', ' '))
        write(author ? `·  ${date}` : date, x, 584, 38, 400, LABEL)
      }
    }
    noShadow()

    // The golden border goes over everything.
    c.strokeStyle = gradient(0, 0, WIDTH, HEIGHT * 0.6, GOLD_LINE)
    c.lineWidth = 2 * BORDER
    c.strokeRect(0, 0, WIDTH, HEIGHT)
    return canvas

    /** "Season 8 · Round 8 of 8 · 13 Dec 2026" */
    function when(race: Race, view: SeasonView, hasDate: boolean) {
      const round = race.roundNumber && `Round ${race.roundNumber} of ${view.races.length}`
      return [seasonName(view.season), round, hasDate && race.startTime && formatDate(race.startTime)].filter(Boolean).join('  ·  ')
    }

    /** Behind the text at the top. */
    function tint() {
      c.fillStyle = gradient(0, 0, WIDTH, 130, [[0, 'rgb(7 20 26 / 0.75)'], [0.6, 'rgb(7 20 26 / 0.35)'], [1, 'rgb(7 20 26 / 0)']])
      c.fillRect(0, 0, WIDTH, HEIGHT)
    }

    function wrap(text: string) {
      const lines = ['']
      for (const word of text.split(/\s+/)) {
        const longer = `${lines.at(-1)} ${word}`.trim()
        if (lines.at(-1) === '' || c.measureText(longer).width <= ROOM) lines[lines.length - 1] = longer
        else lines.push(word)
      }
      return lines
    }
  }
}
