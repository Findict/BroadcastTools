import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'

/** GitHub Pages shows 404.html for every address without a file, which lets the app open any page directly. */
function openEveryPage(): Plugin {
  let folder = ''
  return {
    name: 'open-every-page',
    apply: 'build',
    configResolved: (config) => void (folder = config.build.outDir),
    closeBundle: () => copyFileSync(join(folder, 'index.html'), join(folder, '404.html')),
  }
}

export default defineConfig({
  // The folder in which the site lives, such as "/BroadcastTools/". The deployment fills this in.
  base: process.env.BASE_PATH ? `${process.env.BASE_PATH.replace(/\/$/, '')}/` : '/',
  plugins: [vue(), openEveryPage()],
  server: { port: 5173, strictPort: true },
})
