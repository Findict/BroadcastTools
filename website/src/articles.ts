import { shallowRef } from 'vue'
import type { ArticleSummary } from '../shared/articles'
import { toLeagueTime } from '../shared/time'
import { call } from './api'
import { formatDate } from './format'

/** All published articles, the newest first. Undefined until they are there, and pages work without them. */
export const articles = shallowRef<ArticleSummary[]>()

export async function loadArticles() {
  try {
    articles.value = await call<ArticleSummary[]>('GET', '/articles')
  } catch {
    // What is already there stays.
  }
}

/** "31 Jan 2027", of a moment in seconds. */
export const formatMoment = (seconds: number) => formatDate(toLeagueTime(new Date(seconds * 1000)))
