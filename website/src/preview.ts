import { call } from './api'
import { HEAVY, TEXT } from './drawing'
import { flagUrl } from './flags'
import { createPainter, type Files, type Subject } from './linkPictures'
import { loadPicture } from './picture'
import { league, showMessage } from './store'
import streaksUrl from './streaks.webp'

const files: Files = {
  createCanvas: (width, height) => Object.assign(document.createElement('canvas'), { width, height }),
  streaks: () => loadPicture(streaksUrl),
  siteLogo: () => loadPicture('/logo.png'),
  flag: async (code) => {
    const url = flagUrl(code)
    return url ? loadPicture(url) : null
  },
  upload: (path) => loadPicture(import.meta.env.VITE_API_URL + path),
}

export async function drawPicture(subject: Subject) {
  // One letter of both parts of each font, "latin" and "latin-ext".
  const letters = 'ał'
  await Promise.all([document.fonts.load(`italic 800 40px ${HEAVY}`, letters), ...[400, 600].map((weight) => document.fonts.load(`${weight} 40px ${TEXT}`, letters))])

  const canvas = await createPainter(league.value, files)(subject)
  const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86))
  if (!picture) throw new Error('No picture')
  return picture
}

/**
 * Makes the picture that Discord shows for a link to something that was just published. The next build of the site makes its own.
 * @param path What it is of in the API, such as "/articles/5".
 */
export async function savePreview(path: string, subject: Subject) {
  try {
    await call('PUT', `${path}/preview`, await drawPicture(subject))
  } catch (error) {
    console.error(error)
    showMessage('It is online, but its picture for Discord could not be made. A link shows a general picture until tomorrow.', true)
  }
}
