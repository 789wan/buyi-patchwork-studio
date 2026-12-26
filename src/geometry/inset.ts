import { sampledContour } from './sampling'
import ClipperLib from 'clipper-lib'
import type { Paths } from 'clipper-lib'
import { measureContour, type Outline, type PreparedMotif } from './paths'

interface Seam extends Outline {
  inset: number
}

const precision = 64
const basePolygons = new WeakMap<PreparedMotif, Map<CanvasFillRule, Paths>>()
const insets = new WeakMap<PreparedMotif, Map<string, Seam>>()
const filledMasks = new WeakMap<PreparedMotif, Map<CanvasFillRule, Path2D>>()

function polygons(shape: PreparedMotif, rule: CanvasFillRule) {
  let variants = basePolygons.get(shape)
  if (!variants) {
    variants = new Map()
    basePolygons.set(shape, variants)
  }
  const previous = variants.get(rule)
  if (previous) return previous
  const paths = shape.contours.filter(({ length }) => length > 3).map((contour) => {
    const { length } = contour
    const locate = sampledContour(contour)
    const samples = Math.min(Math.max(16, Math.floor(2400 / shape.contours.length)), Math.max(8, Math.ceil(length / 1.8)))
    return Array.from({ length: samples }, (_, index) => {
      const point = locate(index * length / samples)
      return { X: Math.round(point.x * precision), Y: Math.round(point.y * precision) }
    })
  })
  // A union resolves the SVG fill rule and gives outer rings and holes opposite winding.
  const simple = ClipperLib.Clipper.SimplifyPolygons(paths,
    rule === 'evenodd' ? ClipperLib.PolyFillType.pftEvenOdd : ClipperLib.PolyFillType.pftNonZero)
  variants.set(rule, simple)
  return simple
}

export function resolvedFill(shape: PreparedMotif, rule: CanvasFillRule) {
  let variants = filledMasks.get(shape)
  if (!variants) { variants = new Map(); filledMasks.set(shape, variants) }
  const cached = variants.get(rule)
  if (cached) return cached
  const path = new Path2D(polygons(shape, rule).map(ring =>
    `M ${ring.map(point => `${point.X / precision} ${point.Y / precision}`).join(' L ')} Z`).join(' '))
  variants.set(rule, path)
  return path
}

export function seamOutline(shape: PreparedMotif, rule: CanvasFillRule, inset: number): Seam {
  if (!inset) return { ...shape, inset: 0 }
  let variants = insets.get(shape)
  if (!variants) {
    variants = new Map()
    insets.set(shape, variants)
  }
  const key = `${rule}/${inset}`
  const warmed = variants.get(key)
  if (warmed) return warmed
  const offset = new ClipperLib.ClipperOffset(2, precision * 0.25)
  offset.AddPaths(polygons(shape, rule), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon)
  const inner: Paths = []
  let actualInset = inset
  for (const distance of [inset, inset * 0.5, inset * 0.25]) {
    actualInset = distance
    offset.Execute(inner, -distance * precision)
    if (inner.length) break
  }
  const paths = inner.map((ring) => `M ${ring.map(({ X, Y }) => `${X / precision} ${Y / precision}`).join(' L ')} Z`)
  const outline = { path: new Path2D(paths.join(' ')), contours: paths.map(measureContour), inset: actualInset }
  if (variants.size >= 12) variants.delete(variants.keys().next().value!)
  variants.set(key, outline)
  return outline
}
