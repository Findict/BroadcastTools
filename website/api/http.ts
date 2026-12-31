import type { Role } from '../shared/league'

export interface Env {
  DB: D1Database
  /** Where the site lives, without a slash at the end. */
  SITE_URL: string
  DISCORD_CLIENT_ID: string
  DISCORD_CLIENT_SECRET: string
  /** The Discord user ids that are always admin, separated by commas. */
  ADMIN_DISCORD_IDS?: string
  /** Without this, there are no messages in Discord. */
  DISCORD_BOT_TOKEN?: string
  /** Only set during development and tests, to sign in without the real Discord. */
  DISCORD_URL?: string
}

export interface CurrentUser {
  id: number
  discordId: string
  roles: Role[]
}

export interface Context {
  env: Env
  request: Request
  url: URL
  /** The numbers and texts in the path. */
  params: string[]
  /** Only null on public routes. */
  user: CurrentUser | null
}

/** An error with a message that is meant for the visitor. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export const json = (value: unknown, init?: ResponseInit) => Response.json(value, init)

export const done = () => new Response(null, { status: 204 })

export const now = () => Math.floor(Date.now() / 1000)

export async function readBody(request: Request): Promise<Fields> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new HttpError(400, 'The request is not valid.')
  }
  return new Fields(body)
}

/** Reads fields from a request, and refuses everything that doesn't fit. */
export class Fields {
  private readonly values: Record<string, unknown>

  constructor(body: unknown) {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new HttpError(400, 'The request is not valid.')
    this.values = body as Record<string, unknown>
  }

  text(name: string, label: string, maxLength = 100): string {
    const value = this.optionalText(name, label, maxLength)
    if (value === null) throw new HttpError(400, `${label} is missing.`)
    return value
  }

  optionalText(name: string, label: string, maxLength = 100): string | null {
    const value = this.values[name] ?? null
    if (value === null) return null
    if (typeof value !== 'string') throw new HttpError(400, `${label} is not valid.`)
    const text = value.trim()
    if (text.length > maxLength) throw new HttpError(400, `${label} can't be longer than ${maxLength} characters.`)
    return text === '' ? null : text
  }

  int(name: string, label: string, min = 0, max = 2 ** 31): number {
    const value = this.optionalInt(name, label, min, max)
    if (value === null) throw new HttpError(400, `${label} is missing.`)
    return value
  }

  optionalInt(name: string, label: string, min = 0, max = 2 ** 31): number | null {
    const value = this.values[name] ?? null
    if (value === null) return null
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new HttpError(400, `${label} is not valid.`)
    return value
  }

  bool(name: string): boolean {
    return this.values[name] === true
  }

  oneOf<T extends string>(name: string, label: string, options: readonly T[]): T {
    const value = this.values[name]
    if (!options.includes(value as T)) throw new HttpError(400, `${label} is not valid.`)
    return value as T
  }

  matching(name: string, label: string, pattern: RegExp): string | null {
    const value = this.optionalText(name, label)
    if (value !== null && !pattern.test(value)) throw new HttpError(400, `${label} is not valid.`)
    return value
  }

  flag(): string | null {
    return this.matching('flagCode', 'The flag', /^[a-z]{2}(-[a-z]{2,3})?$/)
  }

  object(name: string, label: string): Fields {
    if (!(name in this.values)) throw new HttpError(400, `${label} is missing.`)
    return new Fields(this.values[name])
  }

  list(name: string, label: string, maxLength: number): unknown[] {
    const value = this.values[name]
    if (!Array.isArray(value) || value.length > maxLength) throw new HttpError(400, `${label} is not valid.`)
    return value
  }
}
