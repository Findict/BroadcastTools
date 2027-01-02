import { isAllowed, type Permission } from '../shared/league'
import * as articles from './articles'
import * as auth from './auth'
import * as claims from './claims'
import * as discord from './discord'
import { HttpError, json, type Context, type Env } from './http'
import * as league from './league'
import * as messages from './messages'
import { getConnection, publish } from './publish'
import * as previews from './previews'
import * as reports from './reports'
import * as reminders from './reminders'
import * as reviews from './reviews'
import * as stories from './stories'

type Handler = (context: Context) => Promise<Response>

/** Who may do something: everyone, everyone who is signed in, or only with that permission. "app" is "submit" with a key for the broadcasting app. */
export type Access = 'public' | 'user' | 'app' | Permission

/** Everything the API can do, and who may do it. In a path, ":" stands for a number and "*" for a text. */
export const routes: [method: string, path: string, access: Access, handler: Handler][] = [
  ['GET', '/api/league', 'public', league.getLeague],
  ['GET', '/api/logos/*', 'public', league.getLogo],
  ['GET', '/api/calendar.ics', 'public', league.getCalendar],
  ['GET', '/api/seasons/:/calendar.ics', 'public', league.getSeasonCalendar],
  // Some calendar apps first ask whether it is there.
  ['HEAD', '/api/calendar.ics', 'public', league.getCalendar],
  ['HEAD', '/api/seasons/:/calendar.ics', 'public', league.getSeasonCalendar],
  ['GET', '/api/races/:/reports', 'public', reports.listReports],
  ['GET', '/api/races/:/stories', 'public', stories.listOfRace],
  ['GET', '/api/drivers/:/stories', 'public', stories.listOfDriver],
  ['GET', '/api/articles', 'public', articles.listArticles],
  ['GET', '/api/articles/:', 'public', articles.getArticle],
  ['GET', '/api/pictures/*', 'public', articles.getPicture],
  ['GET', '/api/previews', 'public', previews.listSlots],
  ['GET', '/api/previews/articles/:', 'public', previews.getArticlePreview],
  ['HEAD', '/api/previews/articles/:', 'public', previews.getArticlePreview],
  ['GET', '/api/previews/reports/:', 'public', previews.getReportPreview],
  ['HEAD', '/api/previews/reports/:', 'public', previews.getReportPreview],
  ['GET', '/api/previews/races/:', 'public', previews.getRacePreview],
  ['HEAD', '/api/previews/races/:', 'public', previews.getRacePreview],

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
  ['PUT', '/api/me/new-driver', 'user', claims.requestDriver],
  ['DELETE', '/api/me/new-driver', 'user', claims.withdrawDriver],

  ['PUT', '/api/me/notifications', 'user', messages.setNotifications],
  ['POST', '/api/me/notifications/test', 'user', messages.testNotifications],

  ['PUT', '/api/me/reminder', 'writing', reminders.setReminder],
  ['POST', '/api/me/reminder/test', 'writing', reminders.testReminder],

  // Only those that they may send.
  ['GET', '/api/messages', 'user', messages.listPending],
  ['POST', '/api/messages/:/send', 'user', messages.sendPending],

  ['GET', '/api/me/articles', 'user', reviews.listOwn],
  ['POST', '/api/me/articles', 'user', reviews.addOwn],
  ['GET', '/api/me/articles/:', 'user', reviews.getOwn],
  ['PUT', '/api/me/articles/:', 'user', reviews.editOwn],
  ['DELETE', '/api/me/articles/:', 'user', reviews.deleteOwn],
  ['POST', '/api/me/articles/:/pictures', 'user', reviews.addOwnPicture],
  ['POST', '/api/me/articles/:/*', 'user', reviews.actOnOwn],

  ['GET', '/api/me/stories', 'user', stories.listOwn],
  ['PUT', '/api/me/stories/:', 'user', stories.setOwn],
  ['DELETE', '/api/me/stories/:', 'user', stories.deleteOwn],

  ['GET', '/api/publish', 'app', getConnection],
  ['POST', '/api/publish', 'app', publish],
  ['GET', '/api/me/keys', 'submit', auth.listKeys],
  ['POST', '/api/me/keys', 'submit', auth.createKey],
  ['DELETE', '/api/me/keys/:', 'submit', auth.deleteKey],
  ['PUT', '/api/races/:/preview', 'submit', previews.setRacePreview],

  ['POST', '/api/seasons', 'results', league.addSeason],
  ['PUT', '/api/seasons/:', 'results', league.editSeason],
  ['DELETE', '/api/seasons/:', 'results', league.deleteSeason],
  ['PUT', '/api/seasons/:/drivers/:', 'results', league.setEntry],
  ['DELETE', '/api/seasons/:/drivers/:', 'results', league.deleteEntry],
  ['POST', '/api/races', 'results', league.addRace],
  ['PUT', '/api/races/:', 'results', league.editRace],
  ['DELETE', '/api/races/:', 'results', league.deleteRace],
  ['PUT', '/api/races/:/results', 'results', league.setResults],
  ['POST', '/api/races/:/reports', 'results', reports.addReport],
  ['PUT', '/api/races/:/order', 'results', reports.setOrder],
  ['GET', '/api/reports/:', 'results', reports.getReport],
  ['PUT', '/api/reports/:', 'results', reports.editReport],
  ['PUT', '/api/reports/:/preview', 'results', previews.setReportPreview],
  ['DELETE', '/api/reports/:', 'results', reports.deleteReport],
  ['POST', '/api/teams', 'results', league.addTeam],
  ['PUT', '/api/teams/:', 'results', league.editTeam],
  ['DELETE', '/api/teams/:', 'results', league.deleteTeam],
  ['POST', '/api/drivers', 'results', league.addDriver],
  ['PUT', '/api/drivers/:', 'results', league.editDriver],
  ['DELETE', '/api/drivers/:', 'results', league.deleteDriver],
  ['POST', '/api/scoring-tables', 'results', league.addScoringTable],
  ['PUT', '/api/scoring-tables/:', 'results', league.editScoringTable],
  ['DELETE', '/api/scoring-tables/:', 'results', league.deleteScoringTable],
  ['POST', '/api/logos', 'results', league.addLogo],
  ['PUT', '/api/logos/:', 'results', league.editLogo],
  ['DELETE', '/api/logos/:', 'results', league.deleteLogo],

  ['GET', '/api/drafts', 'writing', articles.listDrafts],
  ['GET', '/api/drafts/:', 'writing', articles.getDraft],
  ['POST', '/api/articles', 'writing', articles.addArticle],
  ['PUT', '/api/articles/:', 'writing', articles.editArticle],
  ['DELETE', '/api/articles/:', 'writing', articles.deleteArticle],
  ['PUT', '/api/articles/:/picture', 'writing', articles.setPicture],
  ['DELETE', '/api/articles/:/picture', 'writing', articles.deletePicture],
  ['PUT', '/api/articles/:/preview', 'writing', previews.setArticlePreview],
  ['GET', '/api/reviews', 'writing', reviews.listReviews],
  ['GET', '/api/reviews/:', 'writing', reviews.getReview],
  ['PUT', '/api/reviews/:', 'writing', reviews.editReview],
  ['POST', '/api/reviews/:/pictures', 'writing', reviews.addReviewPicture],
  ['POST', '/api/reviews/:/*', 'writing', reviews.actOnReview],

  ['GET', '/api/members', 'admin', auth.listMembers],
  ['PUT', '/api/members/:/access', 'admin', auth.setAccess],
  ['PUT', '/api/members/:/driver', 'admin', claims.setDriver],
  ['PUT', '/api/members/:/names', 'admin', claims.approveNames],
  ['DELETE', '/api/members/:/names', 'admin', claims.rejectNames],
  ['PUT', '/api/members/:/new-driver', 'admin', claims.approveDriver],
  ['DELETE', '/api/members/:/new-driver', 'admin', claims.rejectDriver],
  ['GET', '/api/stories', 'writing', stories.listAll],
  ['PUT', '/api/stories/:/approval', 'writing', stories.decide],
  ['PUT', '/api/stories/:/flag', 'writing', stories.flag],
  ['PUT', '/api/stories/:', 'admin', stories.edit],
  ['DELETE', '/api/stories/:', 'admin', stories.remove],
  ['PUT', '/api/site', 'admin', league.editSite],
  ['GET', '/api/discord', 'admin', discord.getSettings],
  ['PUT', '/api/discord/servers/*', 'admin', discord.setChannels],
  ['DELETE', '/api/discord/servers/*', 'admin', discord.leaveServer],
  ['POST', '/api/discord/test', 'admin', messages.sendTest],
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
    if (access !== 'user' && !isAllowed(user.roles, access === 'app' ? 'submit' : access)) throw new HttpError(403, 'You are not allowed to do this.')

    return handler({ env, request, url, params: match.slice(1), user })
  }

  throw new HttpError(404, 'This does not exist.')
}

/** The reminders and the other messages take turns, as there is a limit on what can be done at once. */
async function sendAll(env: Env) {
  if ((await reminders.sendReminders(env)) === 0) await messages.sendOverdue(env)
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
    return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers })
  },

  /** See "triggers" in wrangler.json. */
  async scheduled(_, env, context) {
    context.waitUntil(sendAll(env))
  },
} satisfies ExportedHandler<Env>
