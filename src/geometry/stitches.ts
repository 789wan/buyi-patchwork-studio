import { sampledContour } from './sampling'
import type { Artboard, LineStitchSettings, StitchSettings, ThreadOptions } from '../editor/model'
import type { Contour, PreparedLine, PreparedMotif } from './paths'
import { filledSide } from './outline'
import { clothOutline } from './cloth'
import { measureContour } from './paths'
import { seamOutline } from './inset'

interface Point { x: number; y: number }
export interface ThreadSegment { points: Point[]; width: number; phase: number; enter: boolean; exit: boolean }

export interface NeedlePaths {
  threads: ThreadSegment[]
  stitches: Path2D
}

const patchCache = new WeakMap<PreparedMotif, Map<string, NeedlePaths>>()
const lineCache = new WeakMap<PreparedLine, Map<string, NeedlePaths>>()

function remember<T extends object>(
  cache: WeakMap<T, Map<string, NeedlePaths>>, source: T, key: string, generate: () => NeedlePaths,
) {
  let entries = cache.get(source)
  if (!entries) {
    entries = new Map()
    cache.set(source, entries)
  }
  const hits = entries.get(key)
  if (hits) return hits
  const result = generate()
  if (entries.size >= 12) entries.delete(entries.keys().next().value!)
  entries.set(key, result)
  return result
}

function needlePaths(): NeedlePaths {
  return { threads: [], stitches: new Path2D() }
}

function pathVertex(path: Path2D, index: number, x: number, y: number) {
  if (index === 0) path.moveTo(x, y)
  else path.lineTo(x, y)
}

function addThread(result: NeedlePaths, points: Point[], width: number, phase: number, enter = true, exit = true) {
  if(points.length<2)return
  result.threads.push({ points, width, phase, enter, exit })
  for(let index=0;index<points.length;index++)pathVertex(result.stitches,index,points[index].x,points[index].y)
}

function trace(point: (distance: number) => Point, a: number, b: number) {
  const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 2.8))
  return Array.from({ length: steps + 1 }, (_, i) => point(a + (b - a) * i / steps))
}

function across(a: Point, b: Point) {
  const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2.8))
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }))
}

function sewContour(
  result: NeedlePaths, contour: {length:number;path:{getPointAtLength(distance:number):Point}}, thread: LineStitchSettings, cap: number, closed = false, side = 1, allowance = 0,
) {
  const { length, path } = contour
  if (!(length > .1)) return
  const locate='getAttribute' in path?sampledContour({path:path as SVGPathElement,length}):(distance:number)=>path.getPointAtLength(distance)
  const point = (distance: number): Point => locate(closed
    ? ((distance % length) + length) % length : Math.max(0, Math.min(distance, length)))
  const offset = (distance: number, depth: number): Point => {
    const center = point(distance)
    const before = point(distance - .55), after = point(distance + .55)
    const h = Math.hypot(after.x - before.x, after.y - before.y) || 1
    return { x: center.x + (before.y - after.y) / h * depth, y: center.y + (after.x - before.x) / h * depth }
  }
  const { kind, width } = thread
  const gap = kind === 'running' && thread.gap > 0 ? thread.gap + width * .72 : thread.gap
  const target = kind === 'satin' ? width * .82 : kind === 'overcast' ? thread.length * .63 : thread.length
  const count = Math.min(cap, Math.max(1, Math.round((length + (closed ? 0 : gap)) / (target + gap))))
  const unit = length / (target * count + gap * (closed ? count : count - 1))
  const step = (target + gap) * unit
  const visible = target * unit

  for (let index = 0; index < count; index++) {
    const start = index * step
    const end = !closed && index === count - 1 ? length : start + visible
    let threadPoints: Point[]
    let strandWidth = width
    if (kind === 'blanket') {
      const bend=Math.min(width*.65,step*.24,thread.length*.24)
      const before=point(start-step*.38),after=point(start+step*.38)
      const reach=(closed||start>step*.5)?Math.min(thread.length*.7,Math.max(width*.6,Math.hypot(after.x-before.x,after.y-before.y)*1.15)):thread.length*.7
      const inner=offset(start,reach*side),turn=offset(start,Math.min(bend,reach*.65)*side),corner=point(start),edge=point(start+bend)
      const curve=Array.from({length:5},(_,i)=>{const t=(i+1)/5,u=1-t;return{x:u*u*turn.x+2*u*t*corner.x+t*t*edge.x,y:u*u*turn.y+2*u*t*corner.y+t*t*edge.y}})
      const last=closed?start+step:Math.min(length,start+step)
      addThread(result,[...across(inner,turn),...curve,...trace(point,start+bend,last).slice(1)],width,(index*.618)%1,true,false)
      continue
    }
    switch (kind) {
      case 'satin': {
        const mid = start + visible * .52
        const reach = thread.length * .5
        const outer = allowance ? Math.min(reach, allowance * .7) : reach
        threadPoints = across(offset(mid - step * .22, -outer * side), offset(mid + step * .22, reach * side))
        strandWidth = width * .75
        break
      }
      case 'overcast': {
        const reach = thread.length * .40
        const outer = allowance ? Math.min(reach, allowance * .63) : reach
        threadPoints = across(offset(start, reach * side), offset(end, -outer * side))
        break
      }
      case 'chain': {
        const spread = Math.max(width * .86, Math.min(visible * .30, width * 1.8))
        threadPoints = Array.from({ length: 17 }, (_, part) => {
          const angle = part * Math.PI / 8
          const x = .5 - Math.cos(angle) * .5
          return offset(start + (end - start) * x, Math.sin(angle) * spread * (.73 + x * .39))
        })
        strandWidth = width * .82
        break
      }
      case 'stem': {
        const tail = closed ? end + step * .48 : Math.min(length, end + step * .48)
        const steps = Math.max(4, Math.ceil((tail - start) / 2))
        threadPoints = Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps
          return offset(start + (tail - start) * t, Math.sin(Math.PI * t) * width * .52 * side)
        })
        break
      }
      case 'back':
        threadPoints = trace(point, end, start)
        break
      case 'running':
        threadPoints = trace(point, start, end)
        break
    }
    addThread(result, threadPoints, strandWidth, (index * .618) % 1)
  }
  if(kind==='blanket'&&!closed){
    addThread(result,across(point(length),offset(length,Math.min(thread.length*.22,width*1.4)*side)),width,.31,false,true)
  }
}

function styleKey(thread: LineStitchSettings) {
  return `${thread.kind}/${thread.width}/${thread.length}/${thread.gap}`
}

export function patchNeedles(shape: PreparedMotif, rule: CanvasFillRule, thread: StitchSettings) {
  return remember(patchCache, shape, `${rule}/${thread.inset}/${styleKey(thread)}`, () => {
    const result = needlePaths()
    const outline = seamOutline(shape, rule, thread.inset)
    const seamRule = thread.inset ? 'nonzero' : rule
    for (const contour of outline.contours) {
      if (contour.length < 3) continue
      const side = filledSide(outline, seamRule, contour)
      if (side) sewContour(result, contour, thread, Math.max(1, Math.floor(900 / outline.contours.length)), true, side, outline.inset)
    }
    return result
  })
}

// Live previews sample the pointer polyline in O(n), avoiding repeated DOM curve measurement.
// Final strokes continue to use their full fitted SVG curve and the normal geometry cache.
export function previewNeedles(points: readonly Point[], thread: LineStitchSettings) {
  const result=needlePaths()
  if(points.length<2)return result
  const distances=[0]
  for(let i=1;i<points.length;i++)distances.push(distances[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y))
  const length=distances.at(-1)!
  const path={getPointAtLength(distance:number){
    let low=0,high=points.length-1
    while(low+1<high){const mid=(low+high)>>1;if(distances[mid]<distance)low=mid;else high=mid}
    const a=points[low],b=points[high],span=distances[high]-distances[low],t=span>0?(distance-distances[low])/span:0
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
  }}
  sewContour(result,{length,path},thread,450)
  return result
}

export function openNeedles(contours: Contour[], thread: ThreadOptions & Pick<LineStitchSettings, 'kind'>) {
  const result = needlePaths()
  for (const contour of contours) sewContour(result, contour, thread, Math.max(1, Math.floor(900 / contours.length)))
  return result
}

export function lineNeedles(shape: PreparedLine, thread: LineStitchSettings) {
  return remember(lineCache, shape, styleKey(thread), () => openNeedles(shape.contours, thread))
}

const boardStitches = new WeakMap<Artboard, NeedlePaths>()

export function artboardNeedles(artboard: Artboard) {
  const finish = artboard.finish
  if (!finish) return undefined
  const cached = boardStitches.get(artboard)
  if (cached) return cached
  const cloth = clothOutline(artboard)
  const d = `M 0 0 H ${artboard.width} V ${artboard.height} H 0 Z`
  const shape = { path: cloth?.path ?? new Path2D(d), contours: [cloth?.edge ?? measureContour(d)],
    width: artboard.width, height: artboard.height }
  const thread = finish.stitch
  const inset = Math.max(1, thread.inset)
  let result: NeedlePaths
  if (finish.mode === 'blanket') {
    result = needlePaths()
    const outline = seamOutline(shape, 'nonzero', inset)
    for (const contour of outline.contours) {
      const side = filledSide(outline, 'nonzero', contour)
      sewContour(result, contour, { ...thread, kind: 'blanket' }, 1400, true, side)
    }
  } else {
    result = patchNeedles(shape, 'nonzero', { ...thread,
      kind: finish.mode === 'wrap' ? 'overcast' : thread.kind,
      inset: finish.mode === 'wrap' ? inset + thread.length * .4 : inset,
    })
  }
  boardStitches.set(artboard, result)
  return result
}
