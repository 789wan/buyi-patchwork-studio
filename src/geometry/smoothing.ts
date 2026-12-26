// Spatial filtering runs once at stroke completion, independent of drawing speed.
export interface Point { x: number; y: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

function resample(points: Point[], closed: boolean) {
  const length = points.reduce((sum, p, i) => sum + (i ? distance(points[i - 1], p) : 0), 0)
    + (closed ? distance(points[0], points.at(-1)!) : 0)
  const step = Math.max(1.5, length / 700)
  const result = [points[0]]
  let remaining = step
  for (let i = 1; i < points.length + Number(closed); i++) {
    let a = points[(i - 1) % points.length]
    const b = points[i % points.length]
    let span = distance(a, b)
    while (span >= remaining && span > 1e-8) {
      a = mix(a, b, remaining / span)
      result.push(a)
      span = distance(a, b)
      remaining = step
    }
    remaining -= span
  }
  if (!closed && distance(result.at(-1)!, points.at(-1)!) > .01) result.push(points.at(-1)!)
  if (closed && distance(result[0], result.at(-1)!) < step * .5) result.pop()
  return { points: result, step }
}

function simplify(points: Point[], tolerance: number) {
  const keep = new Set([0, points.length - 1]), pending = [[0, points.length - 1]]
  while (pending.length) {
    const [a, b] = pending.pop()!, start = points[a], end = points[b]
    const dx = end.x - start.x, dy = end.y - start.y, denominator = dx * dx + dy * dy
    let farthest = -1, maximum = tolerance
    for (let i = a + 1; i < b; i++) {
      const t = denominator ? Math.max(0, Math.min(1, ((points[i].x - start.x) * dx + (points[i].y - start.y) * dy) / denominator)) : 0
      const deviation = distance(points[i], mix(start, end, t))
      if (deviation > maximum) { maximum = deviation; farthest = i }
    }
    if (farthest !== -1) { keep.add(farthest); pending.push([a, farthest], [farthest, b]) }
  }
  return [...keep].sort((a, b) => a - b).map(i => points[i])
}

export function smoothDrawingPath(input: Point[], closed: boolean, percent: number) {
  let points = input.filter((p, i) => !i || distance(p, input[i - 1]) > .001)
  if (closed && points.length > 2 && distance(points[0], points.at(-1)!) <= 3) points = points.slice(0, -1)
  if (points.length < 2) return ''
  const xy = (p: Point) => Number(p.x.toFixed(3)) + ' ' + Number(p.y.toFixed(3))
  const strength = Math.max(0, Math.min(100, percent)) / 100
  if (!strength) return 'M ' + points.map(xy).join(' L ') + (closed ? ' Z' : '')
  const sampled = resample(points, closed)
  points = sampled.points
  const n = points.length
  if (n < 3) return 'M ' + points.map(xy).join(' L ') + (closed ? ' Z' : '')
  const at = (i: number) => points[closed ? (i % n + n) % n : Math.max(0, Math.min(n - 1, i))]
  const turn = (i: number, reach: number) => {
    const a = at(i - reach), b = at(i), c = at(i + reach)
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y
    return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  }
  // A deliberate corner must persist at two spatial scales; isolated jitter does not qualify.
  const near = Math.max(1, Math.round(5 / sampled.step)), far = near * 2
  const corners = new Set<number>()
  for (let i = 0; i < n; i++) {
    if (!closed && (i < near || i >= n - near)) continue
    const a = turn(i, near), b = turn(i, far)
    if (Math.abs(a) < .95 || Math.abs(b) < .95 || a * b <= 0) continue
    let peak = true
    for (let j = -near; j <= near; j++) {
      const other = (i + j + n) % n
      if ((!closed && (i + j < 0 || i + j >= n)) || !j) continue
      const v = Math.abs(turn(other, near))
      if (v > Math.abs(a) + 1e-8 || Math.abs(v - Math.abs(a)) < 1e-8 && other < i) peak = false
    }
    if (peak) corners.add(i)
  }
  const radius = Math.max(1, Math.round((1 + strength * 7) / sampled.step))
  const filtered = points.map((p, i) => {
    if (corners.has(i) || !closed && (i === 0 || i === n - 1)) return p
    let sum = 0, x = 0, y = 0
    for (let j = -radius; j <= radius; j++) {
      // Do not average across a protected corner or an open endpoint.
      const end = i + j
      if (!closed && (end < 0 || end >= n)) continue
      let crosses = false
      for (let k = Math.min(0, j); k <= Math.max(0, j); k++) if (corners.has((i + k + n) % n)) crosses = true
      if (crosses) continue
      const weight = radius + 1 - Math.abs(j), q = at(end)
      sum += weight; x += q.x * weight; y += q.y * weight
    }
    return mix(p, { x: x / sum, y: y / sum }, strength)
  })
  const anchors = [...corners]
  if (!closed) anchors.push(0, n - 1)
  // Two separated anchors avoid treating a closed loop as a degenerate segment.
  if (closed) anchors.push(0, Math.floor(n / 2))
  const stops = [...new Set(anchors)].sort((a, b) => a - b)
  const knots: Point[] = []
  for (let i = 0; i < stops.length - Number(!closed); i++) {
    const a = stops[i], b = stops[(i + 1) % stops.length]
    const segment = b > a ? filtered.slice(a, b + 1) : [...filtered.slice(a), ...filtered.slice(0, b + 1)]
    knots.push(...simplify(segment, .15 + strength * 1.5).slice(0, -1))
  }
  if (!closed) knots.push(filtered.at(-1)!)
  const sharp = new Set([...corners].map(i => filtered[i]))
  const get = (i: number) => knots[closed ? (i + knots.length) % knots.length : Math.max(0, Math.min(knots.length - 1, i))]
  let d = 'M ' + xy(knots[0])
  for (let i = 0; i < knots.length - Number(!closed); i++) {
    const a = get(i), b = get(i + 1), prev = get(i - 1), next = get(i + 2)
    const span = distance(a, b)
    const handle = (origin: Point, from: Point, to: Point, sign: number) => {
      const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy)
      const reach = Math.min(span / 3, len / 6)
      return len ? { x: origin.x + sign * dx / len * reach, y: origin.y + sign * dy / len * reach } : origin
    }
    const c1 = sharp.has(a) ? mix(a, b, 1 / 3) : handle(a, prev, b, 1)
    const c2 = sharp.has(b) ? mix(b, a, 1 / 3) : handle(b, a, next, -1)
    d += ' C ' + xy(c1) + ' ' + xy(c2) + ' ' + xy(b)
  }
  return d + (closed ? ' Z' : '')
}
