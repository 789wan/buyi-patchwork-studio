import { burlapTileFor } from '../assets/burlap'
import { contourFrame } from '../geometry/outline'
import type { Contour } from '../geometry/paths'

const fringes = new WeakMap<Contour, Path2D>()

export function drawClothFringe(context: CanvasRenderingContext2D, edge: Contour, color = '#e4d6ba') {
  let fibers = fringes.get(edge)
  if (!fibers) {
    fibers = new Path2D()
    const count = Math.min(1600, Math.round(edge.length / 2.7))
    for (let index = 0; index < count; index++) {
      const seed = Math.sin((index + 1) * 41.37) * 14181.32
      const uneven = seed - Math.floor(seed)
      const frame = contourFrame(edge, (index + uneven * .76) * edge.length / count)
      if (!frame) continue
      const { x, y, nx, ny } = frame
      const reach = 1.1 + uneven ** 3.1 * 10.5
      const bend = (uneven - .54) * reach * 1.1
      fibers.moveTo(x + nx * 1.2, y + ny * 1.2)
      fibers.quadraticCurveTo(x - nx * reach * .57, y - ny * reach * .57, x - nx * reach - ny * bend, y - ny * reach + nx * bend)
    }
    fringes.set(edge, fibers)
  }
  context.save()
  context.lineWidth = .76
  context.lineCap = 'round'
  context.strokeStyle = color
  context.stroke(fibers)
  context.translate(.3, .6)
  context.strokeStyle = 'rgba(64,51,33,.16)'
  context.lineWidth = .35
  context.stroke(fibers)
  context.restore()
}

export const defaultDeskColor = '#bcb0c7'

// A translucent weave can be laid over any dye colour in both CSS and Canvas.
const deskTile = document.createElement('canvas')
deskTile.width = deskTile.height = 72
const grain = deskTile.getContext('2d')!
grain.drawImage(burlapTileFor('#808080'), 0, 0, 72, 72)
const weave = grain.getImageData(0, 0, 72, 72)
for (let i = 0; i < weave.data.length; i += 4) {
  const relief = weave.data[i] - 128
  const value = relief < 0 ? 0 : 255
  weave.data[i] = weave.data[i + 1] = weave.data[i + 2] = value
  weave.data[i + 3] = Math.min(40, Math.abs(relief) * 1.35)
}
grain.putImageData(weave, 0, 0)
export const deskTexture = deskTile.toDataURL()

export function drawDesk(context: CanvasRenderingContext2D, width: number, height: number, color = defaultDeskColor) {
  context.fillStyle = color
  context.fillRect(0, 0, width, height)
  context.fillStyle = context.createPattern(deskTile, 'repeat') ?? 'transparent'
  context.fillRect(0, 0, width, height)
  const light = context.createRadialGradient(width * .25, height * .08, 0, width * .25, height * .08, Math.max(width, height) * .7)
  light.addColorStop(0, '#fff3ed55')
  light.addColorStop(1, '#fff3ed00')
  context.fillStyle = light
  context.fillRect(0, 0, width, height)
}
