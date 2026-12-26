import { makePatch, newId, type LineStitchSettings, type Motif, type StitchedLine } from '../editor/model'
import { normalizePath, prepareLine } from './paths'
import { smoothDrawingPath } from './smoothing'

export interface DrawPoint {
  x: number
  y: number
}

function center(a: DrawPoint, b: DrawPoint) {
  return `${(a.x + b.x) / 2} ${(a.y + b.y) / 2}`
}

export function handDrawnPatch(points: DrawPoint[], textileId: string, smoothing?: number) {
  if (points.length < 3) return
  const outline = points.slice()
  const first = outline[0]
  const last = outline.at(-1)!
  if (Math.hypot(first.x - last.x, first.y - last.y) <= 3) outline.pop()
  if (outline.length < 3) return

  const area = outline.reduce((total, point, index) => {
    const next = outline[(index + 1) % outline.length]
    return total + point.x * next.y - next.x * point.y
  }, 0)
  if (Math.abs(area) < 115) return

  const start = center(outline.at(-1)!, first)
  const curves = outline.map((point, index) => {
    const next = outline[(index + 1) % outline.length]
    return `Q ${point.x} ${point.y} ${center(point, next)}`
  })
  const geometry = normalizePath(smoothing === undefined ? `M ${start} ${curves.join(' ')} Z` : smoothDrawingPath(outline, true, smoothing), new DOMMatrix())
  if (geometry.width < 8 || geometry.height < 8) return
  const motif: Motif = { id: newId(), name: '手绘布片', path: geometry.path, fillRule: 'evenodd' }
  const patch = makePatch(motif, textileId, geometry.x, geometry.y)
  patch.transform.scale = 1 / geometry.ratio
  return { motif, patch }
}

export function drawingLinePath(points: DrawPoint[]) {
  if (!points.length) return ''
  const [first, ...rest] = points
  const pieces = rest.map((point, index) => {
    const next = rest[index + 1]
    return next ? `Q ${point.x} ${point.y} ${center(point, next)}` : `L ${point.x} ${point.y}`
  })
  return `M ${first.x} ${first.y} ${pieces.join(' ')}`
}

export function handDrawnLine(points: DrawPoint[], stitch: LineStitchSettings, name = '手绘缝线', smoothing?: number): StitchedLine | undefined {
  if (points.length < 2) return
  const normalized = normalizePath(smoothing === undefined ? drawingLinePath(points) : smoothDrawingPath(points, false, smoothing), new DOMMatrix(), false)
  const geometry = { path: normalized.path }
  if (prepareLine(geometry).length / normalized.ratio < 3) return
  return {
    type: 'stitch-line', id: newId(), name, geometry,
    transform: {
      x: normalized.x, y: normalized.y, scale: 1 / normalized.ratio, angle: 0, flipX: false, flipY: false,
    },
    stitch: { ...stitch },
  }
}
