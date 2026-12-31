/** The report of a driver about a race. Called a story in the code, as reports are those of the stewards. */
export interface Story {
  id: number
  raceId: number
  driverId: number
  /** See shared/text.ts for the formatting in it. */
  text: string
  /** In seconds. */
  createdAt: number
}

export type StoryStatus = 'visible' | 'waiting' | 'hidden'

/** What the driver sees of it. */
export interface OwnStory extends Story {
  status: StoryStatus
  revision: number
}

/** What editors and admins see of it. */
export interface ManagedStory extends OwnStory {
  /** The account that wrote it, if that is still there. */
  userId: number | null
  posting: Posting | null
  /** Only an admin can decide about it then. */
  flag: { by: string | null; reason: string | null; at: number } | null
}

export const postings = ['free', 'approval', 'blocked'] as const

/** Whether someone can post right away, only after approval, or not at all. */
export type Posting = (typeof postings)[number]

export const MAX_STORY = 10_000
export const MAX_FLAG_REASON = 500
