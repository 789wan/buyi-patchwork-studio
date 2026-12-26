import { useEffect, useId, useRef, useState, useLayoutEffect, type PointerEvent } from 'react'
import { clothOutline } from '../geometry/cloth'
import type { Artboard, LineStitchSettings } from '../editor/model'
import { drawingLinePath, type DrawPoint } from '../geometry/drawing'
import { previewNeedles } from '../geometry/stitches'
import { paintNeedles } from '../render/draw'

import { SewingGuide } from './SewingGuide'
import { pixelRatio, watchPixelRatio } from './display'
import { geometricOutline, type DrawingShape, type ShapeOutline } from '../geometry/shapes'

interface Draft {
  pointer: number
  points: DrawPoint[]
  end: DrawPoint
  shift: boolean
  client: { x: number; y: number }
}

export function DrawingOverlay({ artboard, thread, shape, rounding, onDraw }: {
  artboard: Artboard
  thread?: LineStitchSettings
  shape: DrawingShape
  rounding: number
  onDraw: (points: DrawPoint[], outline?: ShapeOutline) => void
}) {
  const surface = useRef<SVGSVGElement>(null)
  const clipId = useId()
  const cloth = clothOutline(artboard)
  const boundary = cloth?.edge.path.getAttribute('d') ?? undefined
  const draft = useRef<Draft | null>(null)
  const bounds = useRef<DOMRect | null>(null)
  const outline = useRef<SVGPathElement>(null)
  const origin = useRef<SVGGElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<number | null>(null)
  const [density,setDensity]=useState(()=>Math.min(2,pixelRatio()))
  useEffect(()=>watchPixelRatio(()=>setDensity(Math.min(2,pixelRatio()))),[])
  useLayoutEffect(()=>{if(thread && shape === 'freehand')paintPreview()},[density])

  useEffect(()=>{
    const invalidate=()=>{bounds.current=null}
    const resize=new ResizeObserver(invalidate)
    if(surface.current)resize.observe(surface.current)
    window.addEventListener('resize',invalidate)
    window.addEventListener('scroll',invalidate,true)
    return()=>{resize.disconnect();window.removeEventListener('resize',invalidate);window.removeEventListener('scroll',invalidate,true)}
  },[])

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (!draft.current) return
      if (event.key === 'Escape') {
        event.preventDefault();event.stopImmediatePropagation();clearDraft()
      } else if (event.key === 'Shift' && shape !== 'freehand') {
        draft.current.shift=event.type==='keydown';preview()
      }
    }
    window.addEventListener('keydown',key,true)
    window.addEventListener('keyup',key,true)
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      window.removeEventListener('keydown',key,true)
      window.removeEventListener('keyup',key,true)
    }
  }, [shape, rounding])

  function clearDraft() {
    const current=draft.current
    draft.current=null
    if (current && surface.current?.hasPointerCapture(current.pointer)) surface.current.releasePointerCapture(current.pointer)
    outline.current?.setAttribute('d','')
    if (origin.current) origin.current.style.display='none'
    if (frame.current !== null) {cancelAnimationFrame(frame.current);frame.current=null}
    const c=canvas.current;c?.getContext('2d')?.clearRect(0,0,c.width,c.height)
  }


  function position(event: PointerEvent<SVGSVGElement>): DrawPoint {
    const box = bounds.current ?? (bounds.current=event.currentTarget.getBoundingClientRect())
    const clamp = (value: number, max: number) => Math.round(Math.min(max, Math.max(0, value)) * 10) / 10
    return {
      x: clamp((event.clientX - box.left) * artboard.width / box.width, artboard.width),
      y: clamp((event.clientY - box.top) * artboard.height / box.height, artboard.height),
    }
  }

  function paintPreview() {
    frame.current = null
    const surface = canvas.current
    const context = surface?.getContext('2d')
    if (!surface || !context || !thread) return
    context.setTransform(surface.width / artboard.width, 0, 0, surface.height / artboard.height, 0, 0)
    context.clearRect(0, 0, artboard.width, artboard.height)
    const points = draft.current?.points
    if (points && points.length > 1) {
      context.save()
      if (cloth) context.clip(cloth.path)
      paintNeedles(context, previewNeedles(points, thread), thread, true)
      context.restore()
    }
  }

  function preview() {
    if (shape !== 'freehand') {
      const current=draft.current
      const geometry=current ? geometricOutline(shape,current.points[0],current.end,current.shift,rounding) : undefined
      outline.current?.setAttribute('d',geometry?.path ?? '')
    } else if (!thread) {
      const points = draft.current?.points ?? []
      outline.current?.setAttribute('d', drawingLinePath(points))
    } else if (frame.current === null) {
      frame.current = requestAnimationFrame(paintPreview)
    }
  }

  function addPoint(point: DrawPoint, pointer: number) {
    const current = draft.current
    if (!current || current.pointer !== pointer) return
    const previous = current.points.at(-1)!
    if (Math.hypot(point.x - previous.x, point.y - previous.y) < (thread ? 1.4 : 2.2)) return
    if (current.points.length >= 600) current.points = current.points.filter((_, index, all) => index % 2 === 0 || index === all.length - 1)
    current.points.push(point)
    preview()
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerId !== draft.current?.pointer) return
    if (shape === 'freehand') addPoint(position(event), event.pointerId)
    else { draft.current.end=position(event);draft.current.shift=event.shiftKey;preview() }
  }

  function begin(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0 || draft.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    bounds.current=event.currentTarget.getBoundingClientRect()
    const point = position(event)
    draft.current = { pointer: event.pointerId, points: [point], end: point, shift: event.shiftKey, client: {x:event.clientX,y:event.clientY} }
    if (origin.current) {
      const box=bounds.current!
      origin.current.setAttribute('transform',`translate(${point.x} ${point.y}) scale(${artboard.width/Math.max(1,box.width)} ${artboard.height/Math.max(1,box.height)})`)
      origin.current.style.display=''
    }
    preview()
  }

  function cancel(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerId !== draft.current?.pointer) return
    clearDraft()
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerId !== draft.current?.pointer) return
    // A resize observer may be delivered after pointerup; commit against the current surface.
    bounds.current=event.currentTarget.getBoundingClientRect()
    const end = position(event)
    const current=draft.current
    if (shape !== 'freehand') {
      const geometry=geometricOutline(shape,current.points[0],end,event.shiftKey,rounding)
      const moved=Math.hypot(event.clientX-current.client.x,event.clientY-current.client.y)>=4
      clearDraft()
      if (geometry && moved) onDraw([],geometry)
      return
    }
    const points = current.points
    if (Math.hypot(end.x - points.at(-1)!.x, end.y - points.at(-1)!.y) > .001) points.push(end)
    cancel(event)
    onDraw(points)
  }

  return <>
    {thread && shape === 'freehand' && <canvas ref={canvas} className="thread-preview" width={Math.round(artboard.width * density)}
      height={Math.round(artboard.height * density)} aria-hidden="true" />}
    <svg ref={surface} className="drawing-overlay" data-sewing={!!thread} data-freehand={shape === 'freehand'} data-shaped={!!cloth} aria-label={thread ? '手绘缝线区域' : '手绘布片区域'}
      width={artboard.width} height={artboard.height} viewBox={`0 0 ${artboard.width} ${artboard.height}`} preserveAspectRatio="none"
      onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={cancel} onLostPointerCapture={cancel}>
      {boundary && <>
        <defs><clipPath id={clipId}><path d={boundary} /></clipPath></defs>
        <path className="cloth-hit-area" d={boundary} fill="transparent" />
      </>}
      {(!thread || shape !== 'freehand') && <path ref={outline} clipPath={boundary ? `url(#${clipId})` : undefined} fill="none" stroke={thread?.color ?? 'currentColor'} strokeWidth="2.25" strokeLinecap="round"
        strokeLinejoin="round" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
      {thread && shape !== 'freehand' && <g ref={origin} data-draw-origin="true" aria-hidden="true" style={{display:'none'}}>
        <circle r="5" fill="#fffaf0" stroke="#80679c" strokeWidth="1.5" />
        <circle r="1.8" fill={thread.color} />
      </g>}
    </svg>
    {thread && shape === 'freehand' && <SewingGuide surface={surface} color={thread.color} />}
  </>
}
