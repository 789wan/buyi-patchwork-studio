import type { Contour, Outline } from './paths'

const probe = document.createElement('canvas').getContext('2d')!

export function contourPoint({ path, length }: Contour, distance: number) {
  return path.getPointAtLength(((distance % length) + length) % length)
}

export function contourFrame(contour: Contour, distance: number) {
  const point = contourPoint(contour, distance)
  const before = contourPoint(contour, distance - 0.4)
  const after = contourPoint(contour, distance + 0.4)
  const span = Math.hypot(after.x - before.x, after.y - before.y)
  if (span < 0.001) return undefined
  return { x: point.x, y: point.y, nx: (before.y - after.y) / span, ny: (after.x - before.x) / span }
}

export function filledSide(outline: Outline, rule: CanvasFillRule, contour: Contour) {
  for (const fraction of [0.13, 0.31, 0.57, 0.79]) {
    const frame = contourFrame(contour, fraction * contour.length)
    if (!frame) continue
    const { x, y, nx, ny } = frame
    for (const delta of [0.28, 0.8, 1.7]) {
      const left = probe.isPointInPath(outline.path, x + nx * delta, y + ny * delta, rule)
      const right = probe.isPointInPath(outline.path, x - nx * delta, y - ny * delta, rule)
      if (left !== right) return left ? 1 : -1
    }
  }
  return 0
}
