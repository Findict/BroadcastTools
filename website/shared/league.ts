/** What the API sends to the site, and the other way around. */

export type Role = 'user' | 'editor' | 'admin'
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

export interface Me {
  id: number
  name: string
  avatarUrl: string | null
  role: Role
  claim: Claim | null
  /** Until an admin approves or rejects it. */
  nameRequest: NameRequest | null
}

/** Someone who signed in at least once, as shown to admins. */
export interface Member extends Me {
  username: string
  /** Set up as admin in the configuration, so this can't be changed on the site. */
  isOwner: boolean
  createdAt: number
  lastLoginAt: number
}

const ranks: Record<Role, number> = { user: 0, editor: 1, admin: 2 }

export const hasRole = (role: Role | undefined, needed: Role) => role !== undefined && ranks[role] >= ranks[needed]
