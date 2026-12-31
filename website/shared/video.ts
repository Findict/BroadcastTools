/** Finds the id in any link to a YouTube video, or returns null when it isn't one. */
export function getVideoId(link: string): string | null {
  const text = link.trim()
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const id =
    host === 'youtu.be' ? url.pathname.split('/')[1]
    : host === 'youtube.com' || host === 'youtube-nocookie.com' ? (url.searchParams.get('v') ?? /^\/(?:live|embed|shorts|v)\/([^/]+)/.exec(url.pathname)?.[1])
    : undefined
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`
