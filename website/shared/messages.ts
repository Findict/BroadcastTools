/** What the Discord bot sends messages about. */
export const messageKinds = ['article', 'progress', 'results', 'investigation', 'report'] as const
export type MessageKind = (typeof messageKinds)[number]

/** What can be posted in a channel. An investigation is only for the drivers in it, and progress with an article only for who wrote it. */
export const channelEvents = ['article', 'results', 'report'] as const
export type ChannelEvent = (typeof channelEvents)[number]

export interface DiscordServer {
  id: string
  name: string
  /** Not when someone removed the bot, while it still has channels there. */
  isHere: boolean
  /** What the bot can post in. */
  channels: { id: string; name: string }[]
  /** Where it posts each kind of news. Null when it doesn't. */
  chosen: Record<ChannelEvent, string | null>
}

/** The bot, for admins. */
export interface DiscordSettings {
  hasToken: boolean
  /** To add the bot to a server. */
  inviteUrl: string
  servers: DiscordServer[]
  /** Why it is not known where the bot is. Then the servers are only those with a chosen channel. */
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
  /** The name of the server with the channel. Null for a driver. */
  server: string | null
  /** Whether the picture that everyone gets is there already. */
  hasPreview: boolean
}
