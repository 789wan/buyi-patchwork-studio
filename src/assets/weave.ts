import type { CheckSettings } from '../editor/model'
export type RGB = [number, number, number]
export const hexRgb = (hex: string): RGB => [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]

export function makeTile(rgb: RGB, pattern: string, seed: number, check?: CheckSettings) {
  const canvas = document.createElement('canvas')
  const size = 192
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const image = context.createImageData(size, size)
  let state = seed
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  // Each yarn has its own dye uptake. Periodic warp offsets soften the edges of the woven checks.
  const pitch = 4, count = size / pitch
  const warpDye = Array.from({ length: count }, () => (random() - .5) * 9)
  const weftDye = Array.from({ length: count }, () => (random() - .5) * 7)
  const tau = 2 * Math.PI / size
  const stripe = (coordinate: number, period: number) => Math.max(0, Math.min(1,
    .5 + 2.8 * Math.sin(coordinate * Math.PI * 2 / period)))
  const checkTint = [248, 230, 199]
  const background = check ? hexRgb(check.background) : undefined
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x + .52 * Math.sin(y * tau * 2 + seed) + .36 * Math.sin((x + y) * tau)
      const v = y + .48 * Math.sin(x * tau * 3) + .32 * Math.cos((x - y) * tau)
      const warp = Math.floor(u / pitch), weft = Math.floor(v / pitch)
      const topWarp = (warp + weft) % 2 === 0
      const strand = topWarp ? u : v
      const fiber = (topWarp ? warpDye[(warp + count) % count] : weftDye[(weft + count) % count])
      const grain = fiber - 6 * Math.cos(strand / pitch * Math.PI * 2) + (random() - .5) * 8
        + 2 * Math.sin((x + y) * tau) * Math.cos(y * tau * 2)
      const dye = pattern === 'check' ? (stripe(u, 32) + stripe(v, 32)) * .23
        : pattern === 'stripe' ? .17 * Math.max(0, Math.cos(u * Math.PI / 6)) ** 4 : 0
      const warpBand = stripe(u, 32), weftBand = stripe(v, 32)
      const interlace = .66 * (warpBand + weftBand) / 2 + .34 * (topWarp ? warpBand : weftBand)
      const index = (y * size + x) * 4
      for (let channel = 0; channel < 3; channel++) {
        image.data[index + channel] = background
          ? background[channel] * (1 - interlace) + rgb[channel] * interlace + grain
          : rgb[channel] * (1 - dye) + checkTint[channel] * dye + grain
      }
      image.data[index + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
}

