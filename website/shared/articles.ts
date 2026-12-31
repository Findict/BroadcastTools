/** At most one of these is set. */
export interface About {
  seasonId: number | null
  raceId: number | null
  driverId: number | null
}

export interface ArticleSummary extends About {
  id: number
  title: string
  /** The first words, without formatting. */
  intro: string
  /** Changes with the picture. Null when there is none. */
  pictureVersion: string | null
  /** The driver that the author is, as far as that is confirmed. */
  authorDriverId: number | null
  /** In seconds. Null for a draft. */
  publishedAt: number | null
}

export interface Article extends ArticleSummary {
  /** See shared/text.ts for the formatting in it. */
  text: string
  revision: number
}

export const MAX_TITLE = 120
export const MAX_ARTICLE = 30_000
