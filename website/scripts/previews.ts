import type { ArticleSummary } from '../shared/articles'
import type { PreviewSlots, ReportSummary } from '../shared/league'
import type { Career, League, SeasonView } from '../shared/standings'
import { formatDate, formatLeagueTime, formatPeriod, ordinal, plural, seasonName } from '../src/format'
import { PICTURE_HEIGHT, PICTURE_WIDTH, type Subject } from '../src/linkPictures'

/** What apps such as Discord show for a link to a page. */
export interface Preview {
  /** Without the first slash. Empty for the home page. */
  path: string
  title: string
  description: string
  /** What to draw for it. Without this, it has the picture of the site. */
  subject?: Subject
  /** The full address of its picture, when that is not a file of the site. */
  picture?: string
}

export const SITE_NAME = 'SSR Grand Prix Classics'

export const HOME: Preview = { path: '', title: SITE_NAME, description: 'Seasons, race results and drivers of the SemiSlickRacing Grand Prix Classics.' }

export function getPreviews(league: League, articles: ArticleSummary[]): Preview[] {
  return [
    HOME,
    { path: 'seasons', title: 'Seasons', description: `All ${league.seasons.length} seasons of the SemiSlickRacing Grand Prix Classics, with their calendars, results and standings.` },
    { path: 'drivers', title: 'Drivers', description: 'Everyone who ever raced in the SemiSlickRacing Grand Prix Classics.' },
    { path: 'records', title: 'Records', description: 'The most championships, wins, podiums, fastest laps and wins in a row of all seasons.' },
    { path: 'articles', title: 'Articles', description: 'News and stories about the SemiSlickRacing Grand Prix Classics.' },
    ...articles.map((article) => ({ path: `articles/${article.id}`, title: article.title, description: describeArticle(league, article), subject: { type: 'article' as const, article } })),
    ...league.seasons.map((view) => ({ path: `seasons/${view.season.id}`, title: view.season.title, description: describeSeason(view), subject: { type: 'season' as const, view } })),
    ...league.seasons.flatMap((view) => view.races.map((race) => ({ path: `races/${race.id}`, title: `${race.title}, ${seasonName(view.season)}`, description: describeRace(league, view, race.id), subject: { type: 'race' as const, view, race } }))),
    ...league.data.reports.filter((r) => !r.isDraft).map((report) => {
      const race = league.races.get(report.raceId)!
      const view = league.getSeason(race.seasonId)!
      return { path: `reports/${report.id}`, title: `Steward report: ${race.title}, ${seasonName(view.season)}`, description: describeReport(league, report), subject: { type: 'report' as const, view, race, report } }
    }),
    ...league.data.drivers.map((driver) => ({
      path: `drivers/${driver.id}`,
      title: driver.nickname ? `${driver.name} “${driver.nickname}”` : driver.name,
      description: describeDriver(league.getCareer(driver.id)!),
      subject: { type: 'driver' as const, career: league.getCareer(driver.id)! },
    })),
  ]
}

/**
 * Pages for articles and steward reports that are not published yet, so a link to them works right after that.
 * The API has their picture from that moment on. The next build gives them their own title and description.
 */
export function getSlotPreviews(slots: PreviewSlots, previews: Preview[], apiUrl: string): Preview[] {
  const prepare = (type: 'articles' | 'reports', name: string) =>
    slots[type].map((id) => ({ path: `${type}/${id}`, title: SITE_NAME, description: `A new ${name} has been published. Go and read about it now!`, picture: `${apiUrl}/api/previews/${type}/${id}` }))
  const taken = new Set(previews.map((p) => p.path))
  return [...prepare('articles', 'article'), ...prepare('reports', 'steward report')].filter((p) => !taken.has(p.path))
}

function describeArticle(league: League, { authorDriverId, intro }: ArticleSummary) {
  const author = authorDriverId === null ? undefined : league.drivers.get(authorDriverId)
  return author ? `By ${author.name}` : intro
}

function describeSeason(view: SeasonView) {
  const [champion] = view.drivers
  const [best] = view.teams
  const about = `${plural(view.races.length, 'race')}, ${formatPeriod(view)}.`
  if (view.racesDone === 0 || !champion) return view.races.length > 0 ? about : 'The calendar is not known yet.'

  const isFinished = view.status === 'finished'
  const driver = `${isFinished ? 'Champion' : 'Leader'}: ${champion.driver.name} with ${plural(champion.points, 'point')}.`
  const team = best && best.points > 0 ? ` ${isFinished ? 'Best team' : 'Leading team'}: ${best.team.name}.` : ''
  return `${driver}${team} ${about}`
}

function describeRace(league: League, view: SeasonView, id: number) {
  const race = league.races.get(id)!
  const about = [race.roundNumber && `Round ${race.roundNumber} of ${view.races.length}`, race.laps && plural(race.laps, 'lap')].filter(Boolean).join(', ')
  const podium = league.getResults(id).filter((r) => r.position <= 3 && !r.isDisqualified)
  const parts = podium.length > 0
    ? [podium.map((r) => `${r.position}. ${league.drivers.get(r.driverId)!.name}`).join(', '), race.startTime && formatDate(race.startTime), about]
    : [race.startTime && `${formatDate(race.startTime)}, ${formatLeagueTime(race.startTime)}`, about]
  return parts.filter(Boolean).map((part) => `${part}.`).join(' ')
}

function describeReport(league: League, { drivers }: ReportSummary) {
  const name = (id: number) => league.drivers.get(id)!.name
  const punished = drivers.filter((d) => d.penalty !== null)
  if (punished.length === 0) return `No further action: ${drivers.map((d) => name(d.driverId)).join(', ')}.`
  return `Penalty: ${punished.map((d) => `${name(d.driverId)}, ${d.penalty}`).join('. ')}.`
}

function describeDriver(career: Career) {
  const { titles, wins, podiums, results, bestResult } = career
  const latest = career.seasons.find((s) => s.standing !== null)
  const team = latest?.standing?.team
  const drives = team ? `${team.name} in ${seasonName(latest!.view.season)}. ` : ''
  if (results.length === 0) return `${drives}Has not raced yet.`

  const facts = [
    titles > 0 && plural(titles, 'championship'),
    wins > 0 && plural(wins, 'win'),
    podiums > 0 && plural(podiums, 'podium'),
    wins === 0 && bestResult && `best finish ${ordinal(bestResult.position)}`,
    plural(results.length, 'race'),
  ].filter(Boolean).join(', ')
  return `${drives}${facts[0].toUpperCase()}${facts.slice(1)}.`
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/**
 * Gives a page its own title and description.
 * @param html The page as it was built, with the title and description of the home page.
 * @param siteUrl The full address of the site without a slash at the end, as a picture needs that.
 * @param picture The path of the picture on the site, or its full address.
 */
export function addPreview(html: string, { path, title, description }: Preview, siteUrl?: string, picture?: string) {
  const property = (name: string, content: string) => `<meta property="${name}" content="${escape(content)}" />`
  const tags = [
    `<title>${escape(title === SITE_NAME ? title : `${title} · ${SITE_NAME}`)}</title>`,
    `<meta name="description" content="${escape(description)}" />`,
    property('og:type', 'website'),
    // Discord shows this above the title, so not when that is the same.
    ...(title === SITE_NAME ? [] : [property('og:site_name', SITE_NAME)]),
    property('og:title', title),
    property('og:description', description),
    ...(siteUrl && picture
      ? [
          property('og:url', `${siteUrl}/${path}`),
          property('og:image', new URL(picture, `${siteUrl}/`).href),
          property('og:image:width', String(PICTURE_WIDTH)),
          property('og:image:height', String(PICTURE_HEIGHT)),
          '<meta name="twitter:card" content="summary_large_image" />',
        ]
      : []),
  ]
  return html
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace(/<title>.*?<\/title>/s, () => tags.join('\n    '))
}
