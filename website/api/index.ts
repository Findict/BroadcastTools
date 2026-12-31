import type { Role } from '../shared/league'
import * as auth from './auth'
import * as claims from './claims'
import { HttpError, json, type Context, type Env } from './http'
import * as league from './league'
import { getConnection, publish } from './publish'

type Handler = (context: Context) => Promise<Response>

/** Everything the API can do, and who may do it. "app" is an editor with a key for the broadcasting app. In a path, ":" stands for a number and "*" for a text. */
export const routes: [method: string, path: string, role: Role | 'public' | 'app', handler: Handler][] = [
  ['GET', '/api/league', 'public', league.getLeague],
  ['GET', '/api/logos/*', 'public', league.getLogo],
  ['GET', '/api/calendar.ics', 'public', league.getCalendar],

  ['GET', '/api/auth/login', 'public', auth.login],
  ['GET', '/api/auth/callback', 'public', auth.callback],
  ['POST', '/api/auth/session', 'public', auth.createSession],
  ['DELETE', '/api/auth/session', 'public', auth.logout],

  ['GET', '/api/me', 'user', auth.getMe],
  ['GET', '/api/claims', 'user', claims.listClaimed],
  ['POST', '/api/me/claim', 'user', claims.claimDriver],
  ['DELETE', '/api/me/claim', 'user', claims.releaseDriver],

  ['PUT', '/api/me/flag', 'user', claims.setFlag],
  ['PUT', '/api/me/names', 'user', claims.requestNames],
  ['DELETE', '/api/me/names', 'user', claims.withdrawNames],

  ['GET', '/api/publish', 'app', getConnection],
  ['POST', '/api/publish', 'app', publish],
  ['GET', '/api/me/keys', 'editor', auth.listKeys],
  ['POST', '/api/me/keys', 'editor', auth.createKey],
  ['DELETE', '/api/me/keys/:', 'editor', auth.deleteKey],

  ['POST', '/api/seasons', 'editor', league.addSeason],
  ['PUT', '/api/seasons/:', 'editor', league.editSeason],
  ['DELETE', '/api/seasons/:', 'editor', league.deleteSeason],
  ['PUT', '/api/seasons/:/drivers/:', 'editor', league.setEntry],
  ['DELETE', '/api/seasons/:/drivers/:', 'editor', league.deleteEntry],
  ['POST', '/api/races', 'editor', league.addRace],
  ['PUT', '/api/races/:', 'editor', league.editRace],
  ['DELETE', '/api/races/:', 'editor', league.deleteRace],
  ['PUT', '/api/races/:/results', 'editor', league.setResults],
  ['POST', '/api/teams', 'editor', league.addTeam],
  ['PUT', '/api/teams/:', 'editor', league.editTeam],
  ['DELETE', '/api/teams/:', 'editor', league.deleteTeam],
  ['POST', '/api/drivers', 'editor', league.addDriver],
  ['PUT', '/api/drivers/:', 'editor', league.editDriver],
  ['DELETE', '/api/drivers/:', 'editor', league.deleteDriver],
  ['POST', '/api/scoring-tables', 'editor', league.addScoringTable],
  ['PUT', '/api/scoring-tables/:', 'editor', league.editScoringTable],
  ['DELETE', '/api/scoring-tables/:', 'editor', league.deleteScoringTable],
  ['POST', '/api/logos', 'editor', league.addLogo],
  ['PUT', '/api/logos/:', 'editor', league.editLogo],
  ['DELETE', '/api/logos/:', 'editor', league.deleteLogo],

  ['GET', '/api/members', 'admin', auth.listMembers],
  ['PUT', '/api/members/:/role', 'admin', auth.setRole],
  ['PUT', '/api/members/:/driver', 'admin', claims.setDriver],
  ['PUT', '/api/members/:/names', 'admin', claims.approveNames],
  ['DELETE', '/api/members/:/names', 'admin', claims.rejectNames],
  ['PUT', '/api/site', 'admin', league.editSite],
]

const compiled = routes.map(([method, path, role, handler]) => ({
  method,
  pattern: new RegExp(`^${path.replaceAll('.', '\\.').replaceAll(':', '(\\d{1,9})').replaceAll('*', '(\\w{1,64})')}$`),
  role,
  handler,
}))

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)

  for (const { method, pattern, role, handler } of compiled) {
    const match = request.method === method && pattern.exec(url.pathname)
    if (!match) continue

    const user = role === 'public' ? null : role === 'app' ? await auth.getAppUser(env, request) : await auth.getCurrentUser(env, request)
    if (role !== 'public') auth.requireRole(user, role === 'app' ? 'editor' : role)

    return handler({ env, request, url, params: match.slice(1), user })
  }

  throw new HttpError(404, 'This does not exist.')
}

export default {
  async fetch(request, env) {
    let response: Response
    if (request.method === 'OPTIONS') {
      response = new Response(null, { status: 204 })
    } else {
      try {
        response = await handle(request, env)
      } catch (error) {
        if (!(error instanceof HttpError)) console.error(error)
        response = error instanceof HttpError ? json({ error: error.message }, { status: error.status }) : json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
      }
    }

    // Only the site itself may use this from a browser.
    const headers = new Headers(response.headers)
    headers.set('Access-Control-Allow-Origin', new URL(env.SITE_URL).origin)
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE')
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    headers.set('Access-Control-Max-Age', '86400')
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store')
    return new Response(response.body, { status: response.status, headers })
  },
} satisfies ExportedHandler<Env>
