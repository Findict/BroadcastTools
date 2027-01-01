import { createHash, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getPlatformProxy } from 'wrangler'
import worker from '../api/index'
import type { Env } from '../api/http'
import { BOT_TOKEN, CLIENT_ID, CLIENT_SECRET, startFakeDiscord } from '../scripts/fake-discord.mjs'

const ORIGIN = 'https://api.test'

/** The real API with a fresh database in a temporary folder, made by the same migrations as the real one. */
export async function startApi() {
  const folder = mkdtempSync(join(tmpdir(), 'ssr-league-'))
  execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'migrations', 'apply', 'ssr-league', '--local', '--persist-to', folder], { stdio: 'pipe', env: { ...process.env, CI: '1' } })

  const platform = await getPlatformProxy<{ DB: D1Database }>({ persist: { path: join(folder, 'v3') } })
  const discord = await startFakeDiscord()
  const env: Env = {
    DB: platform.env.DB,
    SITE_URL: 'https://site.test/league',
    DISCORD_CLIENT_ID: CLIENT_ID,
    DISCORD_CLIENT_SECRET: CLIENT_SECRET,
    DISCORD_BOT_TOKEN: BOT_TOKEN,
    DISCORD_URL: discord.url,
    ADMIN_DISCORD_IDS: '100000000000000001, 42',
  }

  const send = (path: string, init?: RequestInit) => worker.fetch(new Request(ORIGIN + path, init) as never, env, {} as never) as Promise<Response>

  /** Sends a request, as someone who is signed in when there is a token. */
  async function call(method: string, path: string, body?: unknown, token?: string) {
    const response = await send(path, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: body === undefined ? undefined : body instanceof Uint8Array ? (body as BodyInit) : JSON.stringify(body),
    })
    const text = await response.text()
    return { status: response.status, body: text === '' ? null : JSON.parse(text) }
  }

  /** Goes to Discord and back, up to the point where the site gets its code. */
  async function visitDiscord(discordId: string) {
    const verifier = randomBytes(32).toString('base64url')
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const toDiscord = new URL((await send(`/api/auth/login?challenge=${challenge}`)).headers.get('Location')!)
    const callback = new URL(toDiscord.searchParams.get('redirect_uri')!)
    callback.search = new URLSearchParams({ code: `code-${discordId}`, state: toDiscord.searchParams.get('state')! }).toString()
    const back = new URL((await send(callback.pathname + callback.search)).headers.get('Location')!)
    return { verifier, callback, back, code: new URLSearchParams(back.hash.slice(1)).get('code') }
  }

  async function signIn(discordId: string): Promise<string> {
    const { code, verifier } = await visitDiscord(discordId)
    return (await call('POST', '/api/auth/session', { code, verifier })).body.token
  }

  /** What Cloudflare does every few minutes. */
  async function runSchedule() {
    const tasks: Promise<unknown>[] = []
    await worker.scheduled({} as never, env, { waitUntil: (task: Promise<unknown>) => tasks.push(task) } as never)
    await Promise.all(tasks)
  }

  async function stop() {
    discord.stop()
    await platform.dispose()
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }

  return { env, messages: discord.messages as Record<string, any>[], send, call, visitDiscord, signIn, runSchedule, stop }
}

export type Api = Awaited<ReturnType<typeof startApi>>
