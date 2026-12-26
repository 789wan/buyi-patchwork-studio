import { Path } from 'fabric/es'
import type { Artboard } from '../editor/model'
import { measureContour, type Contour } from './paths'

export const CLOTH_SHAPES = {
  flat: { label: '整幅画布', d: 'M 0 0 H 100 V 100 H 0 Z' },
  swatch: { label: '手裁方巾', d: 'M 5 7 Q 17 5 32 6 Q 45 7 56 6 T 79 7 Q 89 8 94 7 Q 96 15 95 28 T 95 49 Q 94 57 95 67 T 95 88 Q 96 94 90 94 Q 73 93 64 94 T 44 93 Q 31 92 25 94 T 5 93 Q 4 83 5 71 T 4 51 Q 3 41 5 33 T 5 15 Z' },
  oval: { label: '椭圆绣布', d: 'M 50 6 C 74 6 94 21 94 48 C 94 74 77 94 50 94 C 24 94 6 75 6 50 C 6 23 25 6 50 6 Z' },
  scallop: { label: '波边杯垫', d: 'M 50 8 Q 59 1 68 12 Q 81 9 83 24 Q 95 25 91 40 Q 100 49 92 59 Q 96 72 83 78 Q 80 93 68 89 Q 59 100 50 93 Q 41 100 32 89 Q 19 93 17 78 Q 4 74 8 59 Q 0 50 8 40 Q 5 26 17 23 Q 20 10 32 12 Q 41 1 50 8 Z' },
} as const

export type ClothShape = keyof typeof CLOTH_SHAPES

// The legacy silhouettes include irregular margins inside their 100-unit frame.
const shapeFrames = new Map<ClothShape, { width: number; height: number }>()
export function clothFrame(shape: ClothShape = 'flat') {
  let frame = shapeFrames.get(shape)
  if (!frame) {
    const bounds = new Path(CLOTH_SHAPES[shape].d)
    frame = { width: bounds.width / 100, height: bounds.height / 100 }
    shapeFrames.set(shape, frame)
  }
  return frame
}

interface ClothOutline {
  path: Path2D
  edge: Contour
}

const outlines = new WeakMap<Artboard, ClothOutline>()

export function clothOutline(artboard: Artboard) {
  const shape = artboard.shape ?? 'flat'
  if (shape === 'flat') return undefined
  const cached = outlines.get(artboard)
  if (cached) return cached
  let x = true
  const d = CLOTH_SHAPES[shape].d.replace(/\d+/g, (part) => {
    const coordinate = +part * (x ? artboard.width : artboard.height) / 100
    x = !x
    return coordinate.toFixed(8)
  })
  const outline = { path: new Path2D(d), edge: measureContour(d) }
  outlines.set(artboard, outline)
  return outline
}
