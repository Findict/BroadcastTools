import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'
import { addPreview, getPreviews, HOME, type Preview } from './scripts/previews'
import type { ArticleSummary } from './shared/articles'
import type { LeagueData } from './shared/league'
import { League } from './shared/standings'
import { toLeagueTime } from './shared/time'

/**
 * Every page gets a file of its own, with the title and description that Discord and others show for a link to it.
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
      const save = (file: string, preview: Preview) => {
        mkdirSync(dirname(join(folder, file)), { recursive: true })
        writeFileSync(join(folder, file), addPreview(html, preview, siteUrl))
      }

      save('index.html', HOME)
      save('404.html', HOME)
      const previews = await loadPreviews()
      for (const preview of previews.filter((p) => p.path !== '')) {
        save(`${preview.path}.html`, preview)
        // There is a folder with the same name, for "seasons" next to "seasons/5".
        if (previews.some((p) => p.path.startsWith(`${preview.path}/`))) save(`${preview.path}/index.html`, preview)
      }
    },
  }
}

async function loadPreviews(): Promise<Preview[]> {
  if (!process.env.VITE_API_URL) return []
  const { origin } = new URL(process.env.VITE_API_URL)
  const load = async <T>(path: string) => {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`status ${response.status}`)
    return (await response.json()) as T
  }

  let data: LeagueData
  let articles: ArticleSummary[]
  try {
    ;[data, articles] = await Promise.all([load<LeagueData>('/api/league'), load<ArticleSummary[]>('/api/articles')])
  } catch (e) {
    // The site itself works without them.
    console.warn(`::warning::Links to races, seasons, drivers and articles have no preview of their own, as the API gave no data: ${(e as Error).message}`)
    return []
  }
  return getPreviews(new League(data, toLeagueTime(new Date())), articles, origin)
}

export default defineConfig({
  // The folder in which the site lives, such as "/BroadcastTools/". The deployment fills this in.
  base: process.env.BASE_PATH ? `${process.env.BASE_PATH.replace(/\/$/, '')}/` : '/',
  plugins: [vue(), makePages()],
  server: { port: 5173, strictPort: true },
})
