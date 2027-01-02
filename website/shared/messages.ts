/** What the Discord bot sends messages about. */
export const messageKinds = ['article', 'progress', 'results', 'investigation', 'report'] as const
export type MessageKind = (typeof messageKinds)[number]

/** What can be posted in a channel. An investigation is only for the drivers in it, and progress with an article only for who wrote it. */
export const channelEvents = ['article', 'results', 'report'] as const
export type ChannelEvent = (typeof channelEvents)[number]

export interface DiscordServer {
  name: string
  channels: { id: string; name: string }[]
}

/** The bot, for admins. */
export interface DiscordSettings {
  hasToken: boolean
  /** To add the bot to a server. */
  inviteUrl: string
  /** Null when nothing is posted. */
  channels: Record<ChannelEvent, string | null>
  /** Where the bot is. */
  servers: DiscordServer[]
  /** Why the servers are not known. */
  error: string | null
}

/** What a driver gets private messages about. */
export type Notifications = Record<MessageKind, boolean> & {
  /** Discord refused the last message. */
  isBlocked: boolean
}

/** A message that still has to be sent, for the browser of someone who may do that. It makes the picture. */
export interface PendingMessage {
  id: number
  kind: MessageKind
  /** Of the article, race or report. For progress with an article it is the step in its review. */
  subjectId: number
  /** Whose message it is. Null for a channel. */
  driverId: number | null
  /** Whether the picture that everyone gets is there already. */
  hasPreview: boolean
}
