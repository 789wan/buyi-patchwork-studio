import { LIMITS, newId, type Textile } from '../editor/model'

export function rasterType(bytes: Uint8Array) {
  if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 &&
      bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10) return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  const signature = new TextDecoder('ascii').decode(bytes)
  if (signature.startsWith('RIFF') && signature.slice(8, 12) === 'WEBP') return 'image/webp'
  return undefined
}

export async function importTextile(file: File): Promise<{ textile: Textile; surface: HTMLCanvasElement }> {
  if (file.size > LIMITS.textileBytes) throw new Error('布料图片不能超过 18 MB。')
  const type = rasterType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!type) throw new Error('请选择 PNG、JPG 或 WebP 图片。')
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file.slice(0, file.size, type))
  } catch {
    throw new Error('图片无法读取，请重新保存后再试。')
  }
  try {
    const surface = document.createElement('canvas')
    const scale = Math.min(1, LIMITS.tilePixels / Math.max(image.width, image.height))
    surface.width = Math.max(1, Math.round(image.width * scale))
    surface.height = Math.max(1, Math.round(image.height * scale))
    const context = surface.getContext('2d')
    if (!context) throw new Error('无法创建布料纹理。')
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, surface.width, surface.height)
    const tile = surface.toDataURL('image/png')
    if (tile.length > LIMITS.tileChars) throw new Error('布料纹理过大。')
    const name = file.name.replace(/\.[a-z0-9]+$/i, '').trim().slice(0, 70) || '导入布料'
    const sample = document.createElement('canvas')
    sample.width = sample.height = 8
    const colors = sample.getContext('2d')!
    colors.fillStyle = '#aa926e'
    colors.fillRect(0, 0, 8, 8)
    colors.drawImage(surface, 0, 0, 8, 8)
    const pixels = colors.getImageData(0, 0, 8, 8).data
    const channels = [0, 0, 0]
    for (let index = 0; index < pixels.length; index += 4) {
      for (let channel = 0; channel < 3; channel++) channels[channel] += pixels[index + channel]
    }
    const representativeColor = '#' + channels.map(value => Math.round(value / 64).toString(16).padStart(2, '0')).join('')
    return { textile: { id: newId(), name, tile, imported: true, representativeColor }, surface }
  } finally {
    image.close()
  }
}
