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
