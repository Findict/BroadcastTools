import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'
import { createPainter, type Subject } from './scripts/pictures'
import { addPreview, getPreviews, HOME, type Preview } from './scripts/previews'
import type { ArticleSummary } from './shared/articles'
import type { LeagueData } from './shared/league'
import { League } from './shared/standings'
import { toLeagueTime } from './shared/time'

/**
 * Every page gets a file of its own, with the title, description and picture that Discord and others show for a link to it.
 * They are made from the data at this moment. For anything newer GitHub Pages shows 404.html, which can open any page too.
 */
function makePages(): Plugin {
  let folder = ''
  return {
    name: 'make-pages',
    apply: 'build',
    configResolved: (config) => void (folder = config.build.outDir),
    async closeBundle() {
      const html = readFileSync(join(folder, 'index.html'), 'utf8')
      // GitHub says "http" for an own domain until "Enforce HTTPS" is on.
      const siteUrl = process.env.SITE_URL?.trim().replace(/^http:/, 'https:').replace(/\/+$/, '')
      const write = (file: string, content: string | Buffer) => {
        mkdirSync(dirname(join(folder, file)), { recursive: true })
        writeFileSync(join(folder, file), content)
      }

      const { league, previews } = await loadPreviews()
      const draw = createPainter(league, load)
      const savePicture = async (name: string, subject: Subject) => {
        const picture = await draw(subject)
        write(`previews/${name}.jpg`, picture)
        // Discord keeps a picture for a long time, so a new one needs a new address.
        return `previews/${name}.jpg?v=${createHash('sha256').update(picture).digest('hex').slice(0, 8)}`
      }

      const sitePicture = await savePicture('site', { type: 'site' })
      write('index.html', addPreview(html, HOME, siteUrl, sitePicture))
      write('404.html', addPreview(html, HOME, siteUrl, sitePicture))
      for (const preview of previews.filter((p) => p.path !== '')) {
        const page = addPreview(html, preview, siteUrl, preview.subject ? await savePicture(preview.path, preview.subject) : sitePicture)
        write(`${preview.path}.html`, page)
        // There is a folder with the same name, for "seasons" next to "seasons/5".
        if (previews.some((p) => p.path.startsWith(`${preview.path}/`))) write(`${preview.path}/index.html`, page)
      }
    },
  }
}

/** Gets something from the API. */
async function load(path: string) {
  const response = await fetch(new URL(path, process.env.VITE_API_URL), { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`status ${response.status}`)
  return response.arrayBuffer()
}

async function loadPreviews(): Promise<{ league?: League; previews: Preview[] }> {
  if (!process.env.VITE_API_URL) return { previews: [] }
  const loadJson = async <T>(path: string) => JSON.parse(Buffer.from(await load(path)).toString('utf8')) as T

  let data: LeagueData
  let articles: ArticleSummary[]
  try {
    ;[data, articles] = await Promise.all([loadJson<LeagueData>('/api/league'), loadJson<ArticleSummary[]>('/api/articles')])
  } catch (e) {
    // The site itself works without them.
    console.warn(`::warning::Links to races, seasons, drivers and articles have no preview of their own, as the API gave no data: ${(e as Error).message}`)
    return { previews: [] }
  }
  const league = new League(data, toLeagueTime(new Date()))
  return { league, previews: getPreviews(league, articles) }
}

export default defineConfig({
  // The folder in which the site lives, such as "/BroadcastTools/". The deployment fills this in.
  base: process.env.BASE_PATH ? `${process.env.BASE_PATH.replace(/\/$/, '')}/` : '/',
  plugins: [vue(), makePages()],
  server: { port: 5173, strictPort: true },
})
