import type { ClothShape } from '../geometry/cloth'

export const STITCH_KINDS = ['running', 'back', 'stem', 'chain', 'satin', 'overcast', 'blanket'] as const
export type StitchKind = typeof STITCH_KINDS[number]

export interface Motif {
  id: string
  name: string
  path: string
  fillRule: CanvasFillRule
}

export interface CheckSettings {
  color: string
  background: string
  seed: number
}

export interface Textile {
  id: string
  name: string
  tile: string
  imported?: true
  representativeColor?: string
  check?: CheckSettings
}

export interface Transform {
  x: number
  y: number
  scale: number
  angle: number
  flipX: boolean
  flipY: boolean
}

export type ClothFill = 'solid' | 'burlap'

export interface FabricSettings {
  check?: CheckSettings
  textileId: string
  fill?: ClothFill
  color?: string
  scale: number
  angle: number
  offsetX?: number
  offsetY?: number
}

export interface ThreadOptions {
  enabled?: boolean
  color: string
  width: number
  length: number
  gap: number
}

export interface StitchSettings extends ThreadOptions {
  kind: StitchKind
  inset: number
}

export interface LineStitchSettings extends ThreadOptions {
  kind: StitchKind
}

export interface VectorStroke {
  color: string
  width: number
  lineCap: CanvasLineCap
  lineJoin: CanvasLineJoin
  miterLimit: number
}

export interface LayerGroup {
  id: string
  name: string
  parentId?: string
}

interface LayerMetadata {
  opacity?: number
  groupId?: string
  vectorStroke?: VectorStroke
  presentation?: PresentationMode
  modeSettings?: Partial<Record<PresentationMode, ModeSettings>>
  embroidery?: EmbroiderySettings
}

export function isLettering(layer: Layer): layer is StitchedLine & {embroidery: EmbroiderySettings & {lettering:'single-line'}} { return isStitchedLine(layer) && layer.embroidery?.lettering === 'single-line' }

export const PRESENTATION_MODES = ['patchwork', 'applique', 'thread'] as const
export type PresentationMode = typeof PRESENTATION_MODES[number]
export const PRESENTATION_NAMES = { patchwork: '拼布', applique: '贴布绣', thread: '纯缝线' }
export interface ModeSettings {
  fabric?: FabricSettings
  stitch: StitchSettings
}
export type EmbroideryRole = 'outline' | 'decoration' | 'open' | 'auxiliary'
export interface EmbroideryPath {
  id: string
  name: string
  path: string
  closed: boolean
  fillRule: CanvasFillRule
  role: EmbroideryRole
  enabled: boolean
}
export interface EmbroiderySettings {
  lettering?: 'single-line'
  role?: EmbroideryRole
  enabled?: boolean
  occlusion?: 'visible' | 'all'
  color?: string
  paths?: EmbroideryPath[]
}

export interface Patch extends LayerMetadata {
  vectorFill?: boolean
  id: string
  name: string
  motifId: string
  transform: Transform
  fabric: FabricSettings
  stitch: StitchSettings
}

export interface LineGeometry {
  path: string
}

export interface StitchedLine extends LayerMetadata {
  type: 'stitch-line'
  id: string
  name: string
  geometry: LineGeometry
  transform: Transform
  stitch: LineStitchSettings
}

export type Layer = Patch | StitchedLine

export function isPatch(layer: Layer): layer is Patch {
  return 'motifId' in layer
}

export function isStitchedLine(layer: Layer): layer is StitchedLine {
  return 'type' in layer && layer.type === 'stitch-line'
}

export interface EdgeFinish {
  mode: 'blanket' | 'wrap' | 'sewn'
  stitch: StitchSettings
}

export const DEFAULT_MM_PER_UNIT = .25

export type SizeUnit = 'cm' | 'mm' | 'inch'

export interface Artboard {
  sizeUnit?: SizeUnit
  sizeRatioLocked?: boolean
  mmPerUnit?: number
  width: number
  height: number
  background: string
  deskColor?: string
  textileId?: string
  fill?: ClothFill
  textureScale?: number
  shape?: ClothShape
  edge?: 'frayed' | 'clean'
  finish?: EdgeFinish
}

export interface Reference {
  asset: { png: string }
  x: number
  y: number
  width: number
  scale: number
  angle: number
  opacity: number
  locked: boolean
  visible: boolean
}

export interface Project {
  reference?: Reference
  schemaVersion: 7
  artboard: Artboard
  motifs: Motif[]
  textiles: Textile[]
  layers: Layer[]
  groups?: LayerGroup[]
}

export const LIMITS = {
  layers: 100,
  motifs: 100,
  textiles: 24,
  artboard: 32768,
  pathChars: 48_000,
  pathSegments: 800,
  contours: 40,
  svgBytes: 500_000,
  projectBytes: 27_000_000,
  tileChars: 820_000,
  tilePixels: 384,
  textileBytes: 18 * 1024 * 1024,
  scale: { min: 0.05, max: 8 },
  textureScale: { min: 0.25, max: 3 },
  strokeWidth: { min: 0.5, max: 6 },
  stitchLength: { min: 3, max: 32 },
  stitchGap: { min: 0, max: 24 },
  stitchInset: { min: 0, max: 30 },
} as const

export const STITCH_NAMES: Record<StitchKind, string> = {
  running: '平针',
  back: '回针',
  stem: '茎绣',
  chain: '链式绣',
  satin: '缎面绣',
  overcast: '包边针',
  blanket: '毛毯锁边',
}

export const STITCH_DEFAULTS: Record<StitchKind, Pick<StitchSettings, 'length' | 'gap'>> = {
  running: { length: 10, gap: 6 },
  back: { length: 9, gap: 3 },
  stem: { length: 11, gap: 1 },
  chain: { length: 12, gap: 0 },
  satin: { length: 10, gap: 0 },
  overcast: { length: 13, gap: 5 },
  blanket: { length: 10, gap: 4 },
}

export const defaultLineBrush: LineStitchSettings = {
  kind: 'running', color: '#a074b4', width: 1.8, length: 9, gap: 4,
}

export const defaultArtboard: Artboard = { mmPerUnit: DEFAULT_MM_PER_UNIT, width: 720, height: 960, deskColor: '#bcb0c7', background: '#EBE6DB', textureScale: .30, fill: 'burlap', shape: 'flat', edge: 'clean' }

export function newId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(3)), (part) => part.toString(36)).join('-')
}

export function patchMaterials(textileId: string): Pick<Patch, 'fabric' | 'stitch'> {
  return {
    fabric: { textileId, scale: 1, angle: 0 },
    stitch: { kind: 'running', color: '#f8e4ba', width: 1.65, inset: 9, ...STITCH_DEFAULTS.running },
  }
}

export function makePatch(motif: Motif, textileId: string, x: number, y: number): Patch {
  return {
    id: newId(),
    name: motif.name,
    motifId: motif.id,
    transform: { x, y, scale: 1, angle: 0, flipX: false, flipY: false },
    ...patchMaterials(textileId),
  }
}
