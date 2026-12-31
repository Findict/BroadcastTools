const BASE = import.meta.env.VITE_API_URL
const TOKEN = 'ssr-session'

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export const getToken = () => localStorage.getItem(TOKEN)

export const setToken = (token: string | null) => (token === null ? localStorage.removeItem(TOKEN) : localStorage.setItem(TOKEN, token))

export const logoUrl = (version: string) => `${BASE}/api/logos/${version}`

export const pictureUrl = (version: string) => `${BASE}/api/pictures/${version}`

/** The races of one season or of all, for calendar apps. Those keep looking here for changes. */
export const calendarUrl = (seasonId?: number) => `${new URL(BASE, location.href).origin}/api/${seasonId === undefined ? '' : `seasons/${seasonId}/`}calendar.ics`

export async function call<T = void>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const token = getToken()
  // The data for everyone is the same with or without a session, and without one it doesn't need permission from the browser first.
  const headers: Record<string, string> = token && path !== '/league' ? { Authorization: `Bearer ${token}` } : {}

  let response: Response
  try {
    response = await fetch(`${BASE}/api${path}`, { method, headers, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, 'No connection. Please check your internet and try again.')
  }

  if (!response.ok) {
    const message = await response.json().then((e) => e.error as string, () => 'Something went wrong. Please try again.')
    throw new ApiError(response.status, message)
  }

  return response.status === 204 ? (undefined as T) : response.json()
}

// Signing in, see api/auth.ts for how this works.

const VERIFIER = 'ssr-login-secret'
const RETURN_TO = 'ssr-login-return'

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

/** Without a page to return to, it stays the one of the previous attempt. */
export async function startLogin(returnTo?: string) {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
  localStorage.setItem(VERIFIER, verifier)
  if (returnTo) localStorage.setItem(RETURN_TO, returnTo)

  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  location.href = `${BASE}/api/auth/login?challenge=${challenge}`
}

/** Returns the page they came from. */
export async function finishLogin(code: string): Promise<string> {
  const verifier = localStorage.getItem(VERIFIER)
  if (!verifier) throw new ApiError(400, 'Please sign in with the same browser that you started with.')

  const { token } = await call<{ token: string }>('POST', '/auth/session', { code, verifier })
  setToken(token)
  localStorage.removeItem(VERIFIER)

  const returnTo = localStorage.getItem(RETURN_TO)
  localStorage.removeItem(RETURN_TO)
  return returnTo ?? '/'
}
