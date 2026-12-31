import { isAllowed, type Permission } from '../shared/league'
import * as articles from './articles'
import * as auth from './auth'
import * as claims from './claims'
import { HttpError, json, type Context, type Env } from './http'
import * as league from './league'
import { getConnection, publish } from './publish'
import * as reports from './reports'
import * as stories from './stories'

type Handler = (context: Context) => Promise<Response>

/** Who may do something: everyone, everyone who is signed in, or only with that permission. "app" is a publisher with a key for the broadcasting app. */
export type Access = 'public' | 'user' | 'app' | Permission

/** Everything the API can do, and who may do it. In a path, ":" stands for a number and "*" for a text. */
export const routes: [method: string, path: string, access: Access, handler: Handler][] = [
  ['GET', '/api/league', 'public', league.getLeague],
  ['GET', '/api/logos/*', 'public', league.getLogo],
  ['GET', '/api/calendar.ics', 'public', league.getCalendar],
  ['GET', '/api/races/:/reports', 'public', reports.listReports],
  ['GET', '/api/races/:/stories', 'public', stories.listOfRace],
  ['GET', '/api/drivers/:/stories', 'public', stories.listOfDriver],
  ['GET', '/api/articles', 'public', articles.listArticles],
  ['GET', '/api/articles/:', 'public', articles.getArticle],
  ['GET', '/api/pictures/*', 'public', articles.getPicture],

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

  ['GET', '/api/me/stories', 'user', stories.listOwn],
  ['PUT', '/api/me/stories/:', 'user', stories.setOwn],
  ['DELETE', '/api/me/stories/:', 'user', stories.deleteOwn],

  ['GET', '/api/publish', 'app', getConnection],
  ['POST', '/api/publish', 'app', publish],
  ['GET', '/api/me/keys', 'publisher', auth.listKeys],
  ['POST', '/api/me/keys', 'publisher', auth.createKey],
  ['DELETE', '/api/me/keys/:', 'publisher', auth.deleteKey],

  ['POST', '/api/seasons', 'steward', league.addSeason],
  ['PUT', '/api/seasons/:', 'steward', league.editSeason],
  ['DELETE', '/api/seasons/:', 'steward', league.deleteSeason],
  ['PUT', '/api/seasons/:/drivers/:', 'steward', league.setEntry],
  ['DELETE', '/api/seasons/:/drivers/:', 'steward', league.deleteEntry],
  ['POST', '/api/races', 'steward', league.addRace],
  ['PUT', '/api/races/:', 'steward', league.editRace],
  ['DELETE', '/api/races/:', 'steward', league.deleteRace],
  ['PUT', '/api/races/:/results', 'steward', league.setResults],
  ['POST', '/api/races/:/reports', 'steward', reports.addReport],
  ['PUT', '/api/races/:/order', 'steward', reports.setOrder],
  ['GET', '/api/reports/:', 'steward', reports.getReport],
  ['PUT', '/api/reports/:', 'steward', reports.editReport],
  ['DELETE', '/api/reports/:', 'steward', reports.deleteReport],
  ['POST', '/api/teams', 'steward', league.addTeam],
  ['PUT', '/api/teams/:', 'steward', league.editTeam],
  ['DELETE', '/api/teams/:', 'steward', league.deleteTeam],
  ['POST', '/api/drivers', 'steward', league.addDriver],
  ['PUT', '/api/drivers/:', 'steward', league.editDriver],
  ['DELETE', '/api/drivers/:', 'steward', league.deleteDriver],
  ['POST', '/api/scoring-tables', 'steward', league.addScoringTable],
  ['PUT', '/api/scoring-tables/:', 'steward', league.editScoringTable],
  ['DELETE', '/api/scoring-tables/:', 'steward', league.deleteScoringTable],
  ['POST', '/api/logos', 'steward', league.addLogo],
  ['PUT', '/api/logos/:', 'steward', league.editLogo],
  ['DELETE', '/api/logos/:', 'steward', league.deleteLogo],

  ['GET', '/api/drafts', 'editor', articles.listDrafts],
  ['GET', '/api/drafts/:', 'editor', articles.getDraft],
  ['POST', '/api/articles', 'editor', articles.addArticle],
  ['PUT', '/api/articles/:', 'editor', articles.editArticle],
  ['DELETE', '/api/articles/:', 'editor', articles.deleteArticle],
  ['PUT', '/api/articles/:/picture', 'editor', articles.setPicture],
  ['DELETE', '/api/articles/:/picture', 'editor', articles.deletePicture],

  ['GET', '/api/members', 'admin', auth.listMembers],
  ['PUT', '/api/members/:/permissions', 'admin', auth.setPermissions],
  ['PUT', '/api/members/:/driver', 'admin', claims.setDriver],
  ['PUT', '/api/members/:/names', 'admin', claims.approveNames],
  ['DELETE', '/api/members/:/names', 'admin', claims.rejectNames],
  ['PUT', '/api/members/:/posting', 'admin', stories.setPosting],
  ['GET', '/api/stories', 'admin', stories.listAll],
  ['PUT', '/api/stories/:', 'admin', stories.edit],
  ['DELETE', '/api/stories/:', 'admin', stories.remove],
  ['PUT', '/api/site', 'admin', league.editSite],
]

const compiled = routes.map(([method, path, access, handler]) => ({
  method,
  pattern: new RegExp(`^${path.replaceAll('.', '\\.').replaceAll(':', '(\\d{1,9})').replaceAll('*', '(\\w{1,64})')}$`),
  access,
  handler,
}))

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)

  for (const { method, pattern, access, handler } of compiled) {
    const match = request.method === method && pattern.exec(url.pathname)
    if (!match) continue

    if (access === 'public') return handler({ env, request, url, params: match.slice(1), user: null })

    const user = access === 'app' ? await auth.getAppUser(env, request) : await auth.getCurrentUser(env, request)
    if (!user) throw new HttpError(401, 'Please sign in first.')
    if (access !== 'user' && !isAllowed(user.permissions, access === 'app' ? 'publisher' : access)) throw new HttpError(403, 'You are not allowed to do this.')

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
