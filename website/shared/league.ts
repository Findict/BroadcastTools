import type { Notifications } from './messages'
import type { Reminder } from './reminders'
import type { Posting } from './stories'

/** What the API sends to the site, and the other way around. */

/** What an admin can make someone. Whoever has a confirmed driver profile is a driver by itself, so that is not in here. */
export const roles = ['steward', 'broadcaster', 'editor', 'admin'] as const
export type Role = (typeof roles)[number]

/** What can be done, and which roles may do it. Admins may do everything. */
const permissions = {
  /** Publish results from the broadcasting app. */
  submit: ['steward', 'broadcaster'],
  /** Everything about the races: results, seasons, teams, drivers, and the reports of the stewards. */
  results: ['steward'],
  /** Articles, and approving or flagging the race reports that drivers write. */
  writing: ['editor'],
  /** The members, and the site itself. */
  admin: [],
} satisfies Record<string, Role[]>
export type Permission = keyof typeof permissions

export type ResultStatus = 'finished' | 'dnf'
export type ClaimStatus = 'provisional' | 'confirmed'

export interface Season {
  id: number
  title: string
  shortName: string | null
  /** The number of results that don't count for a driver, starting with the worst. */
  droppedRaces: number
  logoId: number | null
}

export interface Race {
  id: number
  seasonId: number
  title: string
  roundNumber: number | null
  flagCode: string | null
  laps: number | null
  /** Local time in the time zone of the league: "2027-01-31 19:00:00". */
  startTime: string | null
  scoringTableId: number | null
  /** The id of a YouTube video. */
  videoId: string | null
}

export interface Team {
  id: number
  seasonId: number
  name: string
  color: string | null
  flagCode: string | null
  logoId: number | null
}

export interface Driver {
  id: number
  name: string
  nickname: string | null
  flagCode: string | null
}

export interface Entry {
  seasonId: number
  driverId: number
  driverNumber: number | null
  /** Null for a reserve driver. */
  teamId: number | null
}

export interface Result {
  raceId: number
  driverId: number
  position: number
  status: ResultStatus
  fastestLap: boolean
  teamId: number | null
}

/** The numbers of articles and steward reports that are not published yet, but can be before the site is built again. */
export interface PreviewSlots {
  articles: number[]
  reports: number[]
}

/** What everyone may know about a report of the stewards, to show it in the results. */
export interface ReportSummary {
  id: number
  raceId: number
  /** Its drivers are under investigation until it is published. */
  isDraft: boolean
  /** The penalty is always null in a draft. */
  drivers: { driverId: number; penalty: string | null }[]
}

export interface Report {
  id: number
  raceId: number
  /** The id of a YouTube video. */
  videoId: string | null
  description: string | null
  verdict: string | null
  /** In seconds. Null for a draft. */
  publishedAt: number | null
  drivers: { driverId: number; penalty: string | null; dropped: number; isDisqualified: boolean }[]
}

/** Where a driver ended up according to the stewards. "Result.position" is the one on track. */
export interface FinalPosition {
  raceId: number
  driverId: number
  position: number
  /** Then the position is behind everyone else, and gives no points. */
  isDisqualified: boolean
}

export interface ScoringTable {
  id: number
  name: string
  fastestLapPoints: number
  /** The points for each position, the winner first. */
  points: number[]
}

export interface Logo {
  id: number
  name: string
  description: string | null
  version: string
}

export interface LeagueData {
  seasons: Season[]
  races: Race[]
  teams: Team[]
  drivers: Driver[]
  entries: Entry[]
  results: Result[]
  reports: ReportSummary[]
  /** Only of races where the stewards changed the order, and then of everyone in it. */
  finalPositions: FinalPosition[]
  /** The races of which the results on track changed after the stewards made their order. */
  ordersToCheck: number[]
  scoringTables: ScoringTable[]
  logos: Logo[]
  site: SiteSettings
}

/** What admins can change about the site itself. */
export interface SiteSettings {
  discordUrl: string
  /** Null for the logo that comes with the site. */
  logoId: number | null
}

/** A key with which the broadcasting app can send its results. The key itself is only shown once. */
export interface AppKey {
  id: number
  createdAt: number
  lastUsedAt: number | null
}

export interface Claim {
  driverId: number
  status: ClaimStatus
}

/** The names that a driver wants for their own profile. */
export interface NameRequest {
  name: string
  nickname: string | null
}

/** What someone without a driver profile wants for a new one. Nicknames have to be earned. */
export interface DriverRequest {
  name: string
  flagCode: string
}

export interface Me {
  id: number
  name: string
  avatarUrl: string | null
  roles: Role[]
  claim: Claim | null
  /** Until an admin approves or rejects it. */
  nameRequest: NameRequest | null
  /** The same. Never together with a claim. */
  driverRequest: DriverRequest | null
  /** For the race reports that drivers write themselves. */
  posting: Posting
  /** What they get private messages about. Null without a confirmed driver profile. */
  notifications: Notifications | null
  /** When they hear about what is waiting for them. Null for who never has to decide anything. */
  reminder: Reminder | null
  /** How many of their own articles an editor sent back to them. */
  returnedArticles: number
  todo: Todo
}

/** How much there is to do for this user under "Manage". What isn't up to them is not counted. */
export interface Todo {
  /** Race reports of drivers that need approval. */
  stories: number
  /** Those that an editor flagged, for admins. */
  flagged: number
  claims: number
  names: number
  newDrivers: number
  /** Articles by drivers that no editor has claimed yet. */
  articles: number
  /** Those that this editor has claimed. */
  reviews: number
}

/** Someone who signed in at least once, as shown to admins. */
export interface Member extends Omit<Me, 'todo' | 'notifications' | 'reminder' | 'returnedArticles'> {
  username: string
  /** Set up as admin in the configuration, so this can't be changed on the site. */
  isOwner: boolean
  createdAt: number
  lastLoginAt: number
}

export const isAllowed = (own: Role[] | undefined, needed: Permission) => own !== undefined && (own.includes('admin') || (permissions[needed] as Role[]).some((role) => own.includes(role)))
