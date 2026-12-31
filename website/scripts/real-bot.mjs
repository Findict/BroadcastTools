// Lets the test site use a real bot, to see its messages in a real channel. Only for development.
// The token stays in the memory of this program: it is never saved, shown or sent to anything but Discord.

/** Messages can't link to a site on this computer, so they link to the real one. */
const PUBLIC_SITE = 'https://ssr.findict.net'

export function createRealBot(site, discordUrl = 'https://discord.com') {
  let token = null
  let bot = null

  const ask = (path, init, usedToken = token) =>
    fetch(`${discordUrl}/api/v10/${path}`, { ...init, headers: { ...init?.headers, Authorization: `Bot ${usedToken}`, 'User-Agent': `DiscordBot (${PUBLIC_SITE}, 1.0)` }, signal: AbortSignal.timeout(10_000) })

  const getPicture = async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) }).catch(() => null)
    return response?.ok && response.headers.get('Content-Type')?.startsWith('image/') ? response.blob() : null
  }

  async function post(path, message) {
    const embeds = (message.embeds ?? []).map(({ image, ...embed }) => ({ ...embed, url: embed.url?.replace(site, PUBLIC_SITE) }))
    const send = (value, picture) => {
      const form = new FormData()
      form.set('payload_json', JSON.stringify(value))
      if (picture) form.set('files[0]', picture, 'preview.jpg')
      return ask(path, { method: 'POST', body: form })
    }
    // Discord can't get a picture from this computer, so it goes with the message.
    const url = message.embeds?.[0]?.image?.url
    const picture = url && (await getPicture(url))
    if (picture) {
      const response = await send({ ...message, embeds: embeds.map((embed, i) => (i === 0 ? { ...embed, image: { url: 'attachment://preview.jpg' } } : embed)) }, picture)
      // That needs a permission which the bot doesn't need on the real site.
      if (response.status !== 403) return response
    }
    return send({ ...message, embeds })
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
    forward: (path, message) => (message ? post(path, message) : ask(path)),
  }
}
