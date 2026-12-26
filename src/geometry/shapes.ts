import { makePatch, newId, type LineStitchSettings, type Motif, type StitchedLine } from '../editor/model'
import { normalizePath } from './paths'
import type { DrawPoint } from './drawing'

export const DRAWING_SHAPES = ['freehand', 'circle', 'ellipse', 'square', 'rectangle', 'roundedRect', 'triangle', 'heart', 'star', 'line'] as const
export type DrawingShape = typeof DRAWING_SHAPES[number]
export const SHAPE_NAMES: Record<DrawingShape, string> = {
  freehand: '自由手绘', circle: '圆形', ellipse: '椭圆形', square: '正方形', rectangle: '矩形',
  roundedRect: '圆角矩形', triangle: '三角形', heart: '爱心', star: '五角星', line: '直线',
}
export interface ShapeOutline { path: string; closed: boolean; name: string }

// Native contours are mapped to the drag box without the freehand smoothing stage.
function unitPath(shape: DrawingShape, x: number, y: number, w: number, h: number, rounding: number) {
  const p = (u: number, v: number) => (x + u * w) + ' ' + (y + v * h)
  if (shape === 'circle' || shape === 'ellipse') {
    return 'M '+p(.5,0)+' A '+w/2+' '+h/2+' 0 1 1 '+p(.5,1)+' A '+w/2+' '+h/2+' 0 1 1 '+p(.5,0)+' Z'
  }
  if (shape === 'triangle') return 'M '+p(.5,0)+' L '+p(1,1)+' L '+p(0,1)+' Z'
  if (shape === 'heart') return 'M '+p(.5,1)+' C '+p(.4,.88)+' '+p(0,.6)+' '+p(0,.28)
    +' C '+p(0,.1)+' '+p(.12,0)+' '+p(.27,0)+' C '+p(.38,0)+' '+p(.46,.06)+' '+p(.5,.15)
    +' C '+p(.54,.06)+' '+p(.62,0)+' '+p(.73,0)+' C '+p(.88,0)+' '+p(1,.1)+' '+p(1,.28)
    +' C '+p(1,.6)+' '+p(.6,.88)+' '+p(.5,1)+' Z'
  if (shape === 'star') {
    const points = Array.from({length:10},(_,i)=>{
      const angle = -Math.PI/2+i*Math.PI/5, r = i%2 ? .38196601125 : 1
      return {x:Math.cos(angle)*r,y:Math.sin(angle)*r}
    })
    const left=Math.min(...points.map(p=>p.x)), right=-left, top=-1, bottom=Math.cos(Math.PI/5)
    return 'M '+points.map(q=>p((q.x-left)/(right-left),(q.y-top)/(bottom-top))).join(' L ')+' Z'
  }
  const r = shape === 'roundedRect' ? Math.min(w,h)*Math.max(0,Math.min(50,rounding))/100 : 0
  if (!r) return 'M '+p(0,0)+' H '+(x+w)+' V '+(y+h)+' H '+x+' Z'
  return 'M '+(x+r)+' '+y+' H '+(x+w-r)+' A '+r+' '+r+' 0 0 1 '+(x+w)+' '+(y+r)
    +' V '+(y+h-r)+' A '+r+' '+r+' 0 0 1 '+(x+w-r)+' '+(y+h)+' H '+(x+r)
    +' A '+r+' '+r+' 0 0 1 '+x+' '+(y+h-r)+' V '+(y+r)+' A '+r+' '+r+' 0 0 1 '+(x+r)+' '+y+' Z'
}

export function geometricOutline(shape: DrawingShape, start: DrawPoint, end: DrawPoint, shift = false, rounding = 20): ShapeOutline | undefined {
  if (shape === 'freehand') return
  const dx=end.x-start.x, dy=end.y-start.y
  if (shape === 'line') return Math.hypot(dx,dy) < 8 ? undefined
    : {path:'M '+start.x+' '+start.y+' L '+end.x+' '+end.y,closed:false,name:SHAPE_NAMES[shape]}
  let w=Math.abs(dx), h=Math.abs(dy)
  if (shape === 'circle' || shape === 'square' || shift) {
    const ratio = shape === 'triangle' ? 2/Math.sqrt(3) : shape === 'star' ? 2*Math.cos(Math.PI/10)/(1+Math.cos(Math.PI/5)) : 1
    const extent=Math.max(w/ratio,h);w=extent*ratio;h=extent
  }
  if (Math.min(w,h)<8) return
  return {path:unitPath(shape,dx<0?start.x-w:start.x,dy<0?start.y-h:start.y,w,h,rounding),closed:true,name:SHAPE_NAMES[shape]}
}

export function geometricPatch(outline: ShapeOutline, textileId: string) {
  const geometry=normalizePath(outline.path,new DOMMatrix())
  const motif: Motif={id:newId(),name:outline.name,path:geometry.path,fillRule:'nonzero'}
  const patch=makePatch(motif,textileId,geometry.x,geometry.y)
  patch.transform.scale=1/geometry.ratio
  return {motif,patch}
}

export function geometricLine(outline: ShapeOutline, stitch: LineStitchSettings): StitchedLine {
  const geometry=normalizePath(outline.path,new DOMMatrix(),false)
  return {type:'stitch-line',id:newId(),name:outline.name+'缝线',geometry:{path:geometry.path},
    transform:{x:geometry.x,y:geometry.y,scale:1/geometry.ratio,angle:0,flipX:false,flipY:false},stitch:{...stitch}}
}
