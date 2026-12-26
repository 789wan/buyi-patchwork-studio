import { contourFrame, filledSide } from '../geometry/outline'
import type { PreparedMotif } from '../geometry/paths'

const fibers = new WeakMap<PreparedMotif, Map<CanvasFillRule, Path2D>>()
const dyeColors = new WeakMap<CanvasImageSource, string>()
const sample = document.createElement('canvas')
sample.width = sample.height = 1
const sampler = sample.getContext('2d', { willReadFrequently: true })!

export function dyedThread(tile: CanvasImageSource) {
  const previous = dyeColors.get(tile)
  if (previous) return previous
  sampler.clearRect(0, 0, 1, 1)
  sampler.drawImage(tile, 0, 0, 1, 1)
  const [r, g, b] = sampler.getImageData(0, 0, 1, 1).data
  const color = `rgb(${r}, ${g}, ${b})`
  dyeColors.set(tile, color)
  return color
}

function frayedPath(shape: PreparedMotif, rule: CanvasFillRule) {
  let variants = fibers.get(shape)
  if (!variants) {
    variants = new Map()
    fibers.set(shape, variants)
  }
  const previous = variants.get(rule)
  if (previous) return previous
  const path = new Path2D()
  let seed = Math.round(shape.width * 73 + shape.height * 131)
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (const contour of shape.contours) {
    const { length } = contour
    if (length < 18) continue
    const inside = filledSide(shape, rule, contour)
    if (!inside) continue
    const count = Math.min(60, Math.max(2, Math.round(length / 12)))
    for (let index = 0; index < count; index++) {
      const distance = (index + 0.18 + 0.65 * random()) * length / count
      const frame = contourFrame(contour, distance)
      if (!frame) continue
      const { x, y, nx, ny } = frame
      const reach = random() ** 2.5 * 6.8 + 0.6
      const curl = (random() - 0.5) * reach * 1.5
      const dx = -nx * inside
      const dy = -ny * inside
      path.moveTo(x - dx * 0.85, y - dy * 0.85)
      path.quadraticCurveTo(x + dx * reach * 0.65 - dy * curl * 0.3, y + dy * reach * 0.65 + dx * curl * 0.3,
        x + dx * reach - dy * curl, y + dy * reach + dx * curl)
    }
  }
  variants.set(rule, path)
  return path
}

export function drawFray(context: CanvasRenderingContext2D, shape: PreparedMotif, rule: CanvasFillRule, color: string) {
  context.save()
  context.lineWidth = 0.64
  context.lineCap = 'round'
  context.globalAlpha = 0.78
  context.strokeStyle = color
  context.stroke(frayedPath(shape, rule))
  context.restore()
}
