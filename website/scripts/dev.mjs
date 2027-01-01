// Runs the whole site on this computer: a fake Discord, the API with its own local database, and the site itself.
import { spawn, spawnSync } from 'node:child_process'
import { BOT_TOKEN, CLIENT_ID, CLIENT_SECRET, startFakeDiscord, users } from './fake-discord.mjs'
import { createRealBot } from './real-bot.mjs'

const SITE = 'http://localhost:5173'
const API_PORT = 8787

const wrangler = (...args) => ['node_modules/wrangler/bin/wrangler.js', ...args]

const migrated = spawnSync(process.execPath, wrangler('d1', 'migrations', 'apply', 'ssr-league', '--local'), { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: '1' } })
if (migrated.status !== 0) process.exit(1)

const discord = await startFakeDiscord(8799, { site: SITE, realBot: createRealBot(SITE) })
console.log(`Messages of the bot are on ${discord.url}`)

const vars = {
  SITE_URL: SITE,
  DISCORD_URL: discord.url,
  DISCORD_CLIENT_ID: CLIENT_ID,
  DISCORD_CLIENT_SECRET: CLIENT_SECRET,
  DISCORD_BOT_TOKEN: BOT_TOKEN,
  ADMIN_DISCORD_IDS: users[0].id,
}

const children = [
  spawn(process.execPath, wrangler('dev', '--port', String(API_PORT), '--show-interactive-dev-session=false', ...Object.entries(vars).flatMap(([key, value]) => ['--var', `${key}:${value}`])), { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit', env: { ...process.env, VITE_API_URL: `http://localhost:${API_PORT}` } }),
]

/** Cloudflare does this by itself, see "triggers" in wrangler.json. */
const clock = setInterval(() => fetch(`http://localhost:${API_PORT}/cdn-cgi/handler/scheduled`).catch(() => {}), 120_000)

const stop = () => {
  clearInterval(clock)
  children.forEach((child) => child.kill())
  process.exit()
}
children.forEach((child) => child.on('exit', stop))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
