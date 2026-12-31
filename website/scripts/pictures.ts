import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, GlobalFonts, loadImage, type Canvas, type Image } from '@napi-rs/canvas'
import type { League } from '../shared/standings'
import { createPainter as createSharedPainter, type Files, type Subject } from '../src/linkPictures'

/** Without a browser, the fonts have to be read from their files. */
function loadFonts() {
  const add = (font: string, style: string, name: string) => {
    for (const [letters, suffix] of [['latin', ''], ['latin-ext', ' Ext']]) {
      const file = `node_modules/@fontsource/${font}/files/${font}-${letters}-${style}.woff2`
      if (!GlobalFonts.registerFromPath(file, name + suffix)) throw new Error(`This font can't be used: ${file}`)
    }
  }
  add('barlow-condensed', '800-italic', 'Barlow Condensed')
  for (const style of ['400-normal', '400-italic', '600-normal']) add('barlow', style, 'Barlow')
}

/** The stars of the American flag are markers on a line, which the canvas can't draw. So this puts a star on each of its points. */
export function drawMarkers(svg: string) {
  const marker = /<marker id="([^"]+)"[^>]*>(.*?)<\/marker>/s.exec(svg)
  if (!marker) return svg
  return svg.replace(marker[0], '').replace(/<path[^>]*marker-mid="[^"]*"[^>]*? d="([^"]+)"[^>]*\/>/, (_, line: string) => {
    let [x, y] = [0, 0]
    const points: string[] = []
    for (const [, command, numbers] of line.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
      const values = (numbers.match(/-?[\d.]+/g) ?? []).map(Number)
      for (let i = 0; i < values.length; i += command.toLowerCase() === 'h' ? 1 : 2) {
        const isRelative = command === command.toLowerCase()
        x = values[i] + (isRelative ? x : 0)
        if (command.toLowerCase() !== 'h') y = values[i + 1] + (isRelative ? y : 0)
        points.push(`<g transform="translate(${x} ${y})">${marker[2]}</g>`)
      }
    }
    return points.slice(1, -1).join('')
  })
}

/**
 * Makes the pictures of links without a browser.
 * @param load Gets a file of the API, such as "/api/logos/ab12".
 */
export function createPainter(league: League | undefined, load: (path: string) => Promise<ArrayBuffer>) {
  loadFonts()
  const images = new Map<string, Promise<Image | null>>()

  /** Each picture is read once. */
  function get(name: string, read: () => Promise<ArrayBuffer | Buffer> | Buffer) {
    let image = images.get(name)
    if (!image) {
      image = (async () => loadImage(await read()))().catch((e: Error) => {
        console.warn(`::warning::A picture is missing in the previews of links (${name}): ${e.message}`)
        return null
      })
      images.set(name, image)
    }
    return image as unknown as ReturnType<Files['upload']>
  }

  const draw = createSharedPainter(league, {
    createCanvas: (width, height) => createCanvas(width, height) as unknown as HTMLCanvasElement,
    streaks: () => get('streaks', () => readFileSync('src/streaks.webp')),
    siteLogo: () => get('site', () => readFileSync('public/logo.png')),
    async flag(code) {
      const file = join('node_modules/flag-icons/flags/4x3', `${code}.svg`)
      if (!/^[a-z-]+$/.test(code) || !existsSync(file)) return null
      // Without a size, a flag would be drawn small first and enlarged after that.
      return get(`flag ${code}`, () => Buffer.from(drawMarkers(readFileSync(file, 'utf8')).replace('<svg ', '<svg width="640" height="480" ')))
    },
    upload: (path) => get(path, () => load(path)),
  })

  /** @returns A JPEG. */
  return async (subject: Subject): Promise<Buffer> => ((await draw(subject)) as unknown as Canvas).toBuffer('image/jpeg', 86)
}
