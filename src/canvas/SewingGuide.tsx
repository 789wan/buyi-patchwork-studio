import { useId, useLayoutEffect, useRef, type RefObject } from 'react'

/** Screen-space guide. The needle tip is the same pointer used to sample the stroke. */
export function SewingGuide({ surface, color }: { surface: RefObject<SVGSVGElement | null>; color: string }) {
  const id = useId()
  const guide = useRef<SVGSVGElement>(null)
  const needle = useRef<SVGGElement>(null)
  const spool = useRef<SVGGElement>(null)
  const looseThread = useRef<SVGPathElement>(null)

  useLayoutEffect(() => {
    const target = surface.current
    const overlay = guide.current
    if (!target || !overlay) return
    let pointer: { x: number; y: number; pressed: boolean } | null = null
    let frame = 0
    let targetRect: DOMRect | null = null
    let guideRect: DOMRect | null = null

    function paint() {
      frame = 0
      const { width, height } = guideRect ?? (guideRect=overlay!.getBoundingClientRect())
      const compact = width <= 700
      const sx = width - (compact ? 31 : 46), sy = height - (compact ? 153 : 74)
      const x = pointer?.x ?? sx - 62, y = pointer?.y ?? sy - 40
      const angle = pointer?.pressed ? -54 : -43
      const radians = angle * Math.PI / 180
      const eyeX = x + Math.cos(radians) * 32, eyeY = y + Math.sin(radians) * 32
      const slack = Math.min(49, Math.hypot(sx - eyeX, sy - eyeY) * .16)
      const controlX = (sx + eyeX) / 2 - slack * .74
      const controlY = Math.min(height - 7, Math.max(sy, eyeY) + slack)
      needle.current?.setAttribute('transform', `translate(${x} ${y}) rotate(${angle})`)
      spool.current?.setAttribute('transform', `translate(${sx} ${sy})`)
      looseThread.current?.setAttribute('d', `M ${sx - 12} ${sy} Q ${controlX} ${controlY} ${eyeX} ${eyeY}`)
    }

    function refresh() { if (!frame) frame = requestAnimationFrame(paint) }
    function park() { pointer = null; refresh() }
    function measure() { targetRect=null;guideRect=null;park() }
    function track(event: PointerEvent) {
      if (!event.isPrimary) return
      const rect = targetRect ?? (targetRect=target!.getBoundingClientRect())
      pointer = {
        x: Math.min(rect.right, Math.max(rect.left, event.clientX)),
        y: Math.min(rect.bottom, Math.max(rect.top, event.clientY)),
        pressed: (event.buttons & 1) !== 0,
      }
      refresh()
    }
    function release(event: PointerEvent) {
      if (event.pointerType === 'touch' || !target!.matches(':hover')) park()
      else track(event)
    }
    const resize = new ResizeObserver(measure)
    resize.observe(overlay)
    resize.observe(target)
    window.addEventListener('resize',measure)
    window.addEventListener('scroll',measure,true)
    target.addEventListener('pointerenter', track)
    target.addEventListener('pointermove', track)
    target.addEventListener('pointerdown', track)
    target.addEventListener('pointerup', release)
    target.addEventListener('pointercancel', park)
    target.addEventListener('pointerleave', park)
    window.addEventListener('blur', park)
    paint()
    return () => {
      resize.disconnect()
      cancelAnimationFrame(frame)
      target.removeEventListener('pointerenter', track)
      target.removeEventListener('pointermove', track)
      target.removeEventListener('pointerdown', track)
      target.removeEventListener('pointerup', release)
      target.removeEventListener('pointercancel', park)
      target.removeEventListener('pointerleave', park)
      window.removeEventListener('blur', park)
      window.removeEventListener('resize',measure)
      window.removeEventListener('scroll',measure,true)
    }
  }, [surface])

  return <svg ref={guide} className="sewing-guide" aria-hidden="true" focusable="false" style={{ color }}>
    <defs>
      <linearGradient id={id + '-steel'} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#f7f8f7" /><stop offset=".42" stopColor="#ced0d0" /><stop offset="1" stopColor="#61676e" />
      </linearGradient>
      <pattern id={id + '-wind'} width="27" height="3.2" patternUnits="userSpaceOnUse">
        <path d="M-1 2.6L28 1" stroke="#fff6e9" strokeOpacity=".30" strokeWidth=".8" />
      </pattern>
      <path ref={looseThread} id={id + '-thread'} />
    </defs>
    <use href={'#' + id + '-thread'} transform="translate(.6 1.65)" fill="none" stroke="#35232c" opacity=".18" strokeWidth="1.7" />
    <use href={'#' + id + '-thread'} fill="none" stroke="currentColor" strokeWidth="1.45" />
    <g ref={needle}>
      <path d="M1 2.6L35 3.4" fill="none" stroke="#51424b" opacity=".26" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M0 0L28 -1.35Q36 -2.8 36 0Q36 2.8 28 1.35Z M29.5 0a2.5 .67 0 1 0 5 0a2.5 .67 0 1 0 -5 0Z"
        fillRule="evenodd" fill={`url(#${id}-steel)`} stroke="#686b70" strokeWidth=".42" />
      <path d="M30 .1L32.7 .1" stroke="currentColor" strokeWidth=".8" />
    </g>
    <g ref={spool}>
      <rect x="-13" y="-19" width="26" height="38" rx="2" fill="currentColor" />
      <rect x="-13" y="-19" width="26" height="38" rx="2" fill={`url(#${id}-wind)`} />
      <g fill="#f4ecdf" stroke="#bdae9a" strokeWidth=".9">
        <rect x="-17" y="-23" width="34" height="7" rx="3.3" /><rect x="-17" y="16" width="34" height="7" rx="3.3" />
      </g>
      <ellipse cx="0" cy="-19.5" rx="3.9" ry="1.15" fill="#a08d79" />
    </g>
  </svg>
}
