// Lets the test site use a real bot, to see its messages in a real channel. Only for development.
// The token stays in the memory of this program: it is never saved, shown or sent to anything but Discord.

/** Messages can't link to a site on this computer, so they link to the real one. */
const PUBLIC_SITE = 'https://ssr.findict.net'

export function createRealBot(site, discordUrl = 'https://discord.com') {
  let token = null
  let bot = null

  const ask = (path, init, usedToken = token) =>
    fetch(`${discordUrl}/api/v10/${path}`, { ...init, headers: { ...init?.headers, Authorization: `Bot ${usedToken}`, 'User-Agent': `DiscordBot (${PUBLIC_SITE}, 1.0)` }, signal: AbortSignal.timeout(10_000) })

  /** Replaces the addresses of this computer. Pictures go along with the message, as Discord can't get them from here. */
  async function prepare(message, files, ownPicture) {
    const embeds = await Promise.all((message.embeds ?? []).map(async ({ image, author, ...embed }) => {
      const [picture, icon] = await Promise.all([files && attach(files, image?.url, ownPicture), files && attach(files, author?.icon_url)])
      return { ...embed, ...(author && { author: { name: author.name, url: author.url, ...(icon && { icon_url: icon }) } }), ...(picture && { image: { url: picture } }) }
    }))
    return JSON.parse(JSON.stringify({ ...message, embeds }).replaceAll(site, PUBLIC_SITE))
  }

  /** @param ownPicture Already goes along, when the address says so. */
  async function attach(files, url, ownPicture) {
    if (url?.startsWith('attachment:')) {
      if (!ownPicture) return null
      files.push({ name: ownPicture.name, content: ownPicture })
      return url
    }
    const response = url && (await fetch(url, { signal: AbortSignal.timeout(5000) }).catch(() => null))
    const type = /^image\/(png|jpeg|webp)$/.exec(response?.headers?.get('Content-Type') ?? '')?.[1]
    if (!type || !response.ok) return null
    const content = await response.blob()
    const name = `picture${files.length}.${type}`
    files.push({ name, content })
    return `attachment://${name}`
  }

  async function post(path, message, picture) {
    const send = (value, files) => {
      const form = new FormData()
      form.set('payload_json', JSON.stringify(value))
      files.forEach(({ name, content }, i) => form.set(`files[${i}]`, content, name))
      return ask(path, { method: 'POST', body: form })
    }
    const files = []
    const response = await send(await prepare(message, files, picture), files)
    // Files need a permission which the bot doesn't need on the real site.
    return response.status === 403 && files.length > 0 ? send(await prepare(message), []) : response
  }

  /** The people on the test site are not real, so every private message goes to the owner of the bot. */
  async function openPrivate() {
    const answer = await ask('oauth2/applications/@me')
    if (!answer.ok) return answer
    const { owner, team } = await answer.json()
    return ask('users/@me/channels', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: team?.owner_user_id ?? owner.id }) })
  }

  return {
    get bot() {
      return bot
    },
    /** Returns whether Discord accepts the token. */
    async connect(newToken) {
      const response = await ask('users/@me', {}, newToken)
      if (!response.ok) return false
      const { id, username } = await response.json()
      token = newToken
      bot = { id, name: username }
      return true
    },
    disconnect() {
      token = null
      bot = null
    },
    forward: (path, message, picture, method = 'GET') => (!message ? ask(path, { method }) : path === 'users/@me/channels' ? openPrivate() : post(path, message, picture)),
  }
}
