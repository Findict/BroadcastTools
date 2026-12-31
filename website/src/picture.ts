/** Gets a picture to draw it on a canvas. Null when it is not there. */
export async function loadPicture(url: string): Promise<HTMLImageElement | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    let content = await response.blob()
    // Without a size in the file, some browsers can't draw a flag.
    if (content.type.includes('svg')) content = new Blob([(await content.text()).replace('<svg ', '<svg width="640" height="480" ')], { type: 'image/svg+xml' })
    const image = new Image()
    const address = URL.createObjectURL(content)
    image.src = address
    await image.decode().finally(() => URL.revokeObjectURL(address))
    return image
  } catch {
    // A drawing without its logo is better than no drawing.
    return null
  }
}

/** Makes a picture small enough for the site. Throws when the browser can't read the file. */
export async function shrinkPicture(file: Blob, size: number, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  const picture = new Image()
  const url = URL.createObjectURL(file)
  picture.src = url
  await picture.decode().finally(() => URL.revokeObjectURL(url))

  const scale = Math.min(1, size / Math.max(picture.naturalWidth, picture.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale))
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  if (type === 'image/jpeg') {
    // There is nothing transparent in a photo, which would turn black.
    context.fillStyle = '#13262e'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)

  const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  if (!small) throw new Error('No picture')
  return small
}
