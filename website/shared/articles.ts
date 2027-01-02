export const subjectTypes = ['season', 'race', 'driver', 'report'] as const
export type SubjectType = (typeof subjectTypes)[number]

/** Something that an article is about. A "report" is one of the stewards. */
export interface Subject {
  type: SubjectType
  id: number
}

export interface ArticleSummary {
  id: number
  title: string
  /** The first words, without formatting. */
  intro: string
  about: Subject[]
  /** Changes with the picture. Null when there is none. */
  pictureVersion: string | null
  /** The driver that the author is, as far as that is confirmed. */
  authorDriverId: number | null
  /** In seconds. Null for a draft. */
  publishedAt: number | null
  /** A driver sent it in, and agreed about it with an editor. See shared/reviews.ts. */
  isByDriver: boolean
}

export interface Article extends ArticleSummary {
  /** See shared/text.ts for the formatting in it. */
  text: string
  revision: number
  /** The editors who are named, as far as they are drivers. */
  editorDriverIds: number[]
}

/** An article as its editors see it, published or not. */
export interface Draft extends Article {
  /** Whether publishing it posts a message in Discord. */
  willBePosted: boolean
}

export const MAX_TITLE = 120
export const MAX_ARTICLE = 30_000
export const MAX_SUBJECTS = 50
