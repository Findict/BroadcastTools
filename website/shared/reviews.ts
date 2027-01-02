import type { Subject } from './articles'

/** Where an article by a driver is. Only one side can change it at a time. See migrations/0020_articles_by_drivers.sql. */
export type ReviewStatus = 'draft' | 'submitted' | 'claimed' | 'returned' | 'published'

/** What happened to it. In the first two, one side gives a version to the other. */
export type StepAction = 'submitted' | 'returned' | 'rejected' | 'cancelled' | 'published' | 'reopened'

/** Everything that both sides have to agree about. */
export interface ArticleContent {
  title: string
  text: string
  about: Subject[]
  pictureVersion: string | null
  /** The users who are named as editor. */
  credits: number[]
}

export interface Step {
  id: number
  userId: number | null
  /** Of the driver, or else the one in Discord. */
  name: string | null
  action: StepAction
  note: string | null
  /** In seconds. */
  at: number
}

/** In a list. */
export interface ReviewSummary {
  id: number
  title: string
  status: ReviewStatus
  author: string
  /** Who works on it, or did so last. */
  editor: string | null
  editorId: number | null
  /** The last thing that happened. Null when it was never submitted. */
  lastAction: StepAction | null
  changedAt: number
  /** Not for the articles of editors, who publish those themselves. */
  needsReview: boolean
}

export interface Review extends ArticleContent {
  id: number
  revision: number
  status: ReviewStatus
  authorId: number | null
  author: string
  authorDriverId: number | null
  editorId: number | null
  editor: string | null
  /** Whether it is up to this user now. Otherwise the content is the version that was given last. */
  isMine: boolean
  /** Only a driver can be named as editor. */
  canBeCredited: boolean
  /** The last two versions that one side gave to the other. */
  latest: ArticleContent | null
  previous: ArticleContent | null
  /** The oldest first. */
  steps: Step[]
  /** Whether publishing it posts a message in Discord. */
  willBePosted: boolean
}

export const MAX_NOTE = 1000
