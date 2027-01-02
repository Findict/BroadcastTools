import { channelEvents, type ChannelEvent, type PendingMessage } from '../shared/messages'
import { call } from './api'
import { articles, loadArticles } from './articles'
import type { Subject } from './linkPictures'
import { league, loadLeague, may, showMessage } from './store'

/*
 * Sends the messages of the Discord bot that are waiting, see api/messages.ts.
 * It happens here as a browser can draw the pictures, which the API can't.
 */

export const eventNames: Record<ChannelEvent, string> = { article: 'New article', results: 'Race results', report: 'Steward report' }

/** Where the API keeps the picture that everyone gets. */
const paths: Record<ChannelEvent, string> = { article: 'articles', results: 'races', report: 'reports' }

/** What is in the picture that everyone gets. */
function getSubject(kind: PendingMessage['kind'], id: number): Subject | undefined {
  if (kind === 'article') {
    const article = articles.value?.find((a) => a.id === id)
    return article && { type: 'article', article }
  }
  const report = kind === 'results' ? undefined : league.value!.data.reports.find((r) => r.id === id)
  const race = league.value!.races.get(report?.raceId ?? id)
  const view = race && league.value!.getSeason(race.seasonId)
  if (!race || !view || (kind !== 'results' && !report)) return undefined
  return report ? { type: 'report', view, race, report } : { type: 'race', view, race }
}

/** What is in the picture that is only for this driver. Messages about articles have none, and progress with one is not about a race or report. */
function getOwnSubject({ kind, subjectId, driverId }: PendingMessage): Subject | undefined {
  if (driverId === null || kind === 'progress') return undefined
  const subject = getSubject(kind, subjectId)
  if (subject?.type === 'report') return { ...subject, driverId }
  const result = kind === 'results' ? league.value!.getResults(subjectId).find((r) => r.driverId === driverId) : undefined
  return result && subject?.type === 'race' ? { ...subject, type: 'result', result } : undefined
}

/** Makes the picture of something again, as it is now. */
async function saveGeneralPreview(event: ChannelEvent, id: number) {
  const subject = getSubject(event, id)
  const { savePreview } = await import('./preview')
  if (subject) await savePreview(`/${paths[event]}/${id}`, subject)
}

async function sendAll(isQuiet: boolean) {
  const pending = await call<PendingMessage[]>('GET', '/messages')
  if (pending.length === 0) return
  // The results can come from the broadcasting app, after this page was opened.
  await Promise.all([loadLeague(), loadArticles()])
  const { drawPicture } = await import('./preview')

  const done = new Set<string>()
  for (const message of pending) {
    const { id, kind, subjectId, driverId, server } = message
    const event = channelEvents.find((e) => e === kind)
    if (event && !message.hasPreview && !done.has(`${kind} ${subjectId}`)) {
      done.add(`${kind} ${subjectId}`)
      await saveGeneralPreview(event, subjectId)
    }

    const subject = getOwnSubject(message)
    // Better without a picture than not at all.
    const picture = subject && (await drawPicture(subject).catch((error) => void console.error(error)))
    try {
      const { isSent } = await call<{ isSent: boolean }>('POST', `/messages/${id}/send`, picture ?? undefined)
      if (isSent && driverId === null) showMessage(`Posted in Discord: ${server}`)
    } catch (error) {
      console.error(error)
      // Whether a driver can be reached is between them and Discord.
      if (!isQuiet && driverId === null) showMessage(`It is online, but not posted in ${server} on Discord yet. ${(error as Error).message} The website tries again later.`, true)
    }
  }
}

let last: Promise<void> = Promise.resolve()

/**
 * One at a time, so they stay in order. Never fails: what is not sent here is sent by the API after a while.
 * @param isQuiet Without errors, for when nobody asked for it.
 */
export const sendMessages = (isQuiet = false) => (last = last.then(() => sendAll(isQuiet)).catch((error) => console.error(error)))

/** In milliseconds. */
const PAUSE = 60_000

/** Sends what the broadcasting app left, when someone who may do that opens the site or comes back to it. */
export function watchMessages() {
  let checkedAt = 0
  const check = () => {
    if (document.visibilityState !== 'visible' || !league.value || !may('submit', 'writing', 'results') || Date.now() - checkedAt < PAUSE) return
    checkedAt = Date.now()
    void sendMessages(true)
  }
  document.addEventListener('visibilitychange', check)
  check()
}

/** What a test message is about: the latest, as that is what an admin knows best. */
export async function sendTestMessage(event: ChannelEvent, channelId: string) {
  await loadArticles()
  const { data, races, getResults } = league.value!
  const latest = {
    article: () => articles.value?.[0]?.id,
    results: () => [...races.values()].filter((r) => getResults(r.id).length > 0).sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? ''))[0]?.id,
    report: () => data.reports.findLast((r) => !r.isDraft)?.id,
  }[event]()
  if (latest !== undefined) await saveGeneralPreview(event, latest)
  await call('POST', '/discord/test', { event, channelId, subjectId: latest ?? null })
}
