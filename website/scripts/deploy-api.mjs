// Puts the API and its database online. Used by the "Website" workflow on GitHub.
// The database is made once. After that only new files in "migrations" are applied, so its data stays.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const needed = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'ADMIN_DISCORD_IDS', 'SITE_URL']
const missing = needed.filter((name) => !process.env[name]?.trim())
if (missing.length > 0) fail(`Not everything is filled in yet: ${missing.join(', ')}. See website/README.md.`)
const [DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, ADMIN_DISCORD_IDS, SITE_URL] = needed.slice(2).map((name) => process.env[name].trim())
// The site works without the bot.
const botToken = process.env.DISCORD_BOT_TOKEN?.trim()

const CONFIG = 'wrangler.deploy.json'
const config = JSON.parse(readFileSync('wrangler.json', 'utf8'))
const database = config.d1_databases[0]
const folder = mkdtempSync(join(tmpdir(), 'deploy-'))

try {
  const find = () => JSON.parse(wrangler(['d1', 'list', '--json'], true)).find((d) => d.name === database.database_name)
  let existing = find()
  if (!existing) {
    console.log('Making the database. This only happens the first time.')
    wrangler(['d1', 'create', database.database_name, '--location', 'weur'])
    existing = find()
  }
  if (!existing) fail('The database could not be made.')

  database.database_id = existing.uuid
  // GitHub says "http" for an own domain until "Enforce HTTPS" is on, but signing in only works with https.
  config.vars = { SITE_URL: SITE_URL.replace(/^http:/, 'https:').replace(/\/+$/, ''), DISCORD_CLIENT_ID, ADMIN_DISCORD_IDS }
  writeFileSync(CONFIG, JSON.stringify(config, null, 2))

  wrangler(['d1', 'migrations', 'apply', database.database_name, '--remote', '--config', CONFIG])

  const secrets = join(folder, 'secrets.json')
  const output = join(folder, 'output.ndjson')
  writeFileSync(secrets, JSON.stringify({ DISCORD_CLIENT_SECRET, ...(botToken && { DISCORD_BOT_TOKEN: botToken }) }), { mode: 0o600 })
  wrangler(['deploy', '--config', CONFIG, '--secrets-file', secrets], false, { WRANGLER_OUTPUT_FILE_PATH: output })

  const lines = existsSync(output) ? readFileSync(output, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []
  const address = lines.find((line) => line.type === 'deploy')?.targets?.find((target) => target.includes('workers.dev'))
  if (!address) fail('The API is online, but its address is unknown. Look in the log above.')

  const url = new URL(address.startsWith('http') ? address : `https://${address}`).origin
  console.log(`The API is online at ${url}`)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`)
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `The API is online.\n\nThe redirect address that has to be filled in at Discord (once):\n\n\`${url}/api/auth/callback\`\n`)
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
  rmSync(CONFIG, { force: true })
}

function wrangler(args, isCaptured = false, env = {}) {
  const result = spawnSync(process.execPath, [process.env.WRANGLER_PATH ?? 'node_modules/wrangler/bin/wrangler.js', ...args], {
    stdio: ['ignore', isCaptured ? 'pipe' : 'inherit', 'inherit'],
    encoding: 'utf8',
    env: { ...process.env, CI: '1', ...env },
  })
  if (result.status !== 0) {
    if (isCaptured) console.log(result.stdout)
    throw new Error(`"wrangler ${args.slice(0, 3).join(' ')}" failed. The reason is in the log above.`)
  }
  return result.stdout
}

function fail(message) {
  console.log(`::error::${message}`)
  process.exitCode = 1
  throw new Error(message)
}
