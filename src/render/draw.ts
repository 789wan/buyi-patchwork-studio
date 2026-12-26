import { burlapTileFor } from '../assets/burlap'
import { texturePattern } from './texture'
import { paintCotton } from './thread'
import { fabricTile } from '../assets/check'
import { clothOutline } from '../geometry/cloth'
import { drawClothFringe } from './clothSurface'
import { prepareLine, prepareMotif } from '../geometry/paths'
import { artboardNeedles, lineNeedles, patchNeedles, type NeedlePaths } from '../geometry/stitches'
import { drawFray, dyedThread } from './fray'
import { isStitchedLine, isPatch, type Artboard, type Layer, type Motif, type Patch, type Project, type StitchedLine, type Textile, type LineStitchSettings, type VectorStroke, type EmbroideryRole, type StitchSettings, type Transform } from '../editor/model'
import { modeSettings, presentationStitch } from '../editor/presentation'
import { embroideryGeometry } from '../geometry/embroidery'
import { resolvedFill } from '../geometry/inset'

export type Tiles = ReadonlyMap<string, CanvasImageSource>
const occlusionCache = new WeakMap<Transform, { covers: { motif: Motif; transform: Transform }[]; masks: Path2D[] }>()

const substrate = document.createElement('canvas')
substrate.width = substrate.height = 24
const weave = substrate.getContext('2d')!
for (let row = 0; row < 24; row++) {
  for (let column = 0; column < 24; column++) {
    const light = (row % 3 === 0) !== (column % 3 === 0)
    weave.fillStyle = light ? 'rgba(255,255,255,.25)' : 'rgba(81,61,39,.055)'
    weave.fillRect(column, row, 1, 1)
  }
}

export function drawArtboard(
  context: CanvasRenderingContext2D, artboard: Artboard, textiles: readonly Textile[], tiles: Tiles, shadow = false,
) {
  const cloth = clothOutline(artboard)
  const textile = textiles.find(({ id }) => id === artboard.textileId)
  const tile = artboard.fill === 'burlap' ? burlapTileFor(artboard.background)
    : !artboard.fill && textile ? tiles.get(textile.tile) : undefined
  context.save()
  if (shadow) {
    const scale = Math.hypot(context.getTransform().a, context.getTransform().b)
    context.shadowColor = 'rgba(51,42,25,.29)'
    context.shadowBlur = 15 * scale
    context.shadowOffsetY = 7 * scale
  }
  context.fillStyle = artboard.background
  if (cloth) context.fill(cloth.path)
  else context.fillRect(0, 0, artboard.width, artboard.height)
  context.shadowColor = 'transparent'
  const scale = artboard.textureScale ?? 1
  const burlap = artboard.fill === 'burlap' || artboard.textileId === 'burlap-light'
  const transform = new DOMMatrix().scale(tile ? (burlap ? scale * .91 : scale) : 1)
  const pattern = artboard.fill === 'solid' ? null : texturePattern(context, tile ?? substrate, transform)
  if (pattern) {
    context.fillStyle = pattern
    if (cloth) context.fill(cloth.path)
    else context.fillRect(0, 0, artboard.width, artboard.height)
  }
  if (cloth && artboard.edge !== 'clean') drawClothFringe(context, cloth.edge, tile ? dyedThread(tile) : artboard.fill === 'solid' ? artboard.background : undefined)
  const border = artboardNeedles(artboard)
  if (border && artboard.finish) {
    context.save()
    if (cloth) context.clip(cloth.path)
    else {
      context.beginPath()
      context.rect(0, 0, artboard.width, artboard.height)
      context.clip()
    }
    paintNeedles(context, border, { ...artboard.finish.stitch,
      kind: artboard.finish.mode === 'blanket' ? 'blanket' : artboard.finish.mode === 'wrap' ? 'overcast' : artboard.finish.stitch.kind })
    context.restore()
  }
  context.restore()
}

export function drawPatch(
  context: CanvasRenderingContext2D,
  patch: Patch,
  motif: Motif,
  textile: Textile,
  tiles: Tiles,
) {
  const shape = prepareMotif(motif)
  const color = patch.fabric.color ?? '#aa926e'
  const tile = patch.fabric.fill === 'burlap' ? burlapTileFor(color)
    : !patch.fabric.fill ? fabricTile(patch.fabric, textile, tiles) : undefined
  const pattern = tile && texturePattern(context, tile, new DOMMatrix()
    .translate(patch.fabric.offsetX ?? 0, patch.fabric.offsetY ?? 0).rotate(patch.fabric.angle).scale(patch.fabric.scale))
  const { path } = shape
  const { fillRule } = motif
  const matrix = context.getTransform()
  const pixelScale = Math.hypot(matrix.a, matrix.b)
  context.save()
  context.shadowColor = patch.vectorFill ? 'transparent' : 'rgba(60,44,34,0.19)'
  context.shadowBlur = 2.8 * pixelScale
  context.shadowOffsetY = 1.5 * pixelScale
  context.shadowOffsetX = 0.45 * pixelScale
  context.fillStyle = patch.fabric.fill ? color : '#aa926e'
  context.fill(path, fillRule)
  context.shadowColor = 'transparent'
  if ((patch.presentation === 'patchwork' || patch.stitch.enabled !== false) && patch.stitch.inset) drawFray(context, shape, fillRule, tile ? dyedThread(tile) : color)
  if (pattern) {
    context.fillStyle = pattern
    context.fill(path, fillRule)
  }

  if (patch.vectorStroke) drawVectorStroke(context, path, patch.vectorStroke)
  if (patch.stitch.enabled !== false) {
    if (patch.stitch.inset) context.clip(path, fillRule)
    paintNeedles(context, patchNeedles(shape, fillRule, patch.stitch), patch.stitch)
  }
  context.restore()
}

export function paintNeedles(context: CanvasRenderingContext2D, needles: NeedlePaths, thread: LineStitchSettings, preview = false) {
  paintCotton(context, needles, thread, preview)
}

function drawStitchedLine(context: CanvasRenderingContext2D, line: StitchedLine) {
  if (line.stitch.enabled === false && line.vectorStroke) {
    drawVectorStroke(context, new Path2D(line.geometry.path), line.vectorStroke)
    return
  }
  paintNeedles(context, lineNeedles(prepareLine(line.geometry), line.stitch), line.stitch)
}

function drawVectorStroke(context: CanvasRenderingContext2D, path: Path2D, stroke: VectorStroke) {
  context.save()
  context.strokeStyle = stroke.color
  context.lineWidth = stroke.width
  context.lineCap = stroke.lineCap
  context.lineJoin = stroke.lineJoin
  context.miterLimit = stroke.miterLimit
  context.stroke(path)
  context.restore()
}

// Composite fabric, outlines and stitches together so overlapping passes share one opacity.
let opacityBuffer: HTMLCanvasElement | undefined
export function layerRenderer(project: Project, tiles: Tiles) {
  const render = baseRenderer(project, tiles)
  return (layer: Layer) => {
    const view = render(layer)
    const opacity = layer.opacity ?? 1
    if (opacity === 1) return view
    return { ...view, draw(ctx: CanvasRenderingContext2D) {
      if (!opacity) return
      const matrix = ctx.getTransform()
      const halfW = view.width / 2 + 64, halfH = view.height / 2 + 64
      const dx = Math.abs(matrix.a)*halfW + Math.abs(matrix.c)*halfH
      const dy = Math.abs(matrix.b)*halfW + Math.abs(matrix.d)*halfH
      const x = Math.max(0, Math.floor(matrix.e-dx)), y = Math.max(0, Math.floor(matrix.f-dy))
      const w = Math.min(ctx.canvas.width, Math.ceil(matrix.e+dx))-x
      const h = Math.min(ctx.canvas.height, Math.ceil(matrix.f+dy))-y
      if (w <= 0 || h <= 0) return
      const surface = opacityBuffer ??= document.createElement('canvas')
      if (surface.width < w || surface.height < h) {
        surface.width = w
        surface.height = h
      }
      const buffer = surface.getContext('2d')!
      buffer.clearRect(0,0,w,h)
      buffer.save()
      buffer.setTransform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e-x,matrix.f-y)
      try { view.draw(buffer) } finally { buffer.restore() }
      ctx.save()
      ctx.resetTransform()
      ctx.globalAlpha *= opacity
      ctx.drawImage(surface,0,0,w,h,x,y,w,h)
      ctx.restore()
    }}
  }
}

function baseRenderer(project: Project, tiles: Tiles) {
  const motifs = new Map(project.motifs.map((motif) => [motif.id, motif]))
  const textiles = new Map(project.textiles.map((textile) => [textile.id, textile]))
  const matrix = (layer: Layer) => {
    const t = layer.transform
    return new DOMMatrix().translate(t.x, t.y).rotate(t.angle).scale(t.scale * (t.flipX ? -1 : 1), t.scale * (t.flipY ? -1 : 1))
  }
  const clipFor = (layer: Layer) => {
    const covers = project.layers.slice(project.layers.indexOf(layer) + 1).filter(isPatch)
      .filter(cover => cover.embroidery?.role !== 'auxiliary' && (cover.opacity ?? 1) === 1)
    const cached = occlusionCache.get(layer.transform)
    if (cached && cached.covers.length === covers.length && covers.every((cover, index) =>
      cached.covers[index].motif === motifs.get(cover.motifId) && cached.covers[index].transform === cover.transform)) return cached.masks
    const inverse = matrix(layer).inverse()
    const masks = covers.map(cover => {
        const motif = motifs.get(cover.motifId)!
        const mask = new Path2D()
        mask.rect(-1_000_000, -1_000_000, 2_000_000, 2_000_000)
        mask.addPath(resolvedFill(prepareMotif(motif), motif.fillRule), inverse.multiply(matrix(cover)))
        return mask
      })
    occlusionCache.set(layer.transform, { covers: covers.map(cover => ({ motif: motifs.get(cover.motifId)!, transform: cover.transform })), masks })
    return masks
  }
  return (layer: Layer) => {
    const settings = layer.presentation ? modeSettings(layer, layer.presentation, project.textiles) : undefined
    const effective = settings ? { ...layer,
      ...(isPatch(layer) ? { fabric: settings.fabric ?? layer.fabric, vectorFill: false, vectorStroke: undefined } : {}),
      stitch: { ...settings.stitch,
        ...(isPatch(layer) && layer.presentation === 'patchwork' ? { enabled: false } : {}) },
    } : layer
    const stitch = presentationStitch(effective)
    if (layer.presentation === 'thread') {
      const motif = isPatch(layer) ? motifs.get(layer.motifId)! : undefined
      const shape = motif ? prepareMotif(motif) : prepareLine((layer as StitchedLine).geometry)
      const custom = layer.embroidery?.paths?.map(path => ({ path, geometry: embroideryGeometry(path) }))
      const needsClipping = layer.embroidery?.occlusion !== 'all' && (layer.embroidery?.occlusion === 'visible' ||
        (custom ? custom.some(item => item.path.enabled && item.path.role === 'outline') : (layer.embroidery?.role ?? (motif ? 'outline' : 'open')) === 'outline'))
      const masks = needsClipping ? clipFor(layer) : []
      const draw = (context: CanvasRenderingContext2D) => {
        if (layer.embroidery?.enabled === false || settings!.stitch.enabled === false || layer.embroidery?.role === 'auxiliary') return
        const paint = (role: EmbroideryRole, operation: () => void) => {
          if (role === 'auxiliary') return
          context.save()
          if (layer.embroidery?.occlusion === 'visible' || (!layer.embroidery?.occlusion && role === 'outline')) {
            for (const mask of masks) context.clip(mask, 'evenodd')
          }
          operation()
          context.restore()
        }
        if (custom) {
          for (const { path, geometry } of custom) {
            if (!path.enabled) continue
            paint(path.role, () => {
              const ratio = geometry.ratio
              const thread: StitchSettings = { ...settings!.stitch,
                width: settings!.stitch.width * ratio, length: settings!.stitch.length * ratio,
                gap: settings!.stitch.gap * ratio, inset: settings!.stitch.inset * ratio }
              context.translate(geometry.x, geometry.y)
              context.scale(1 / ratio, 1 / ratio)
              const needles = geometry.shape ? patchNeedles(geometry.shape, path.fillRule, thread) : lineNeedles(geometry.line!, thread)
              paintNeedles(context, needles, thread)
            })
          }
        } else {
          paint(layer.embroidery?.role ?? (motif ? 'outline' : 'open'), () => {
            const needles = motif ? patchNeedles(prepareMotif(motif), motif.fillRule, settings!.stitch)
              : lineNeedles(prepareLine((layer as StitchedLine).geometry), settings!.stitch)
            paintNeedles(context, needles, settings!.stitch)
          })
        }
      }
      const extent = Math.max(settings!.stitch.length, settings!.stitch.width * 4) + 8
      const width = Math.max(shape.width / 2, ...(custom ?? []).map(item => Math.abs(item.geometry.x) + item.geometry.width / 2)) * 2 + extent * 2
      const height = Math.max(shape.height / 2, ...(custom ?? []).map(item => Math.abs(item.geometry.y) + item.geometry.height / 2)) * 2 + extent * 2
      return { width, height, draw }
    }
    if (isStitchedLine(layer)) {
      const { width, height } = prepareLine(layer.geometry)
      const { kind, length, width: threadWidth } = stitch
      const inset = stitch.enabled === false ? (layer.vectorStroke?.width ?? threadWidth) * 2 + 5
        : (kind === 'blanket' ? length*1.5+threadWidth*2 : kind === 'satin' || kind === 'overcast' ? length : threadWidth * 4) + 5
      return {
        width: width + inset,
        height: height + inset,
        draw: (context: CanvasRenderingContext2D) => drawStitchedLine(context, effective as StitchedLine),
      }
    }
    const motif = motifs.get(layer.motifId)
    const patch = effective as Patch
    const textile = textiles.get(patch.fabric.textileId)
    if (!motif || !textile) throw new Error('工程缺少布片素材。')
    const { width, height } = prepareMotif(motif)
    const padding = (layer.vectorStroke?.width ?? 0) * (layer.vectorStroke?.miterLimit ?? 1)
    return { width: width + padding, height: height + padding, draw: (context: CanvasRenderingContext2D) => drawPatch(context, patch, motif, textile, tiles) }
  }
}

export function drawProject(context: CanvasRenderingContext2D, project: Project, tiles: Tiles, withDesk = false) {
  drawArtboard(context, project.artboard, project.textiles, tiles, withDesk)
  const cloth = clothOutline(project.artboard)
  context.save()
  if (cloth) context.clip(cloth.path)
  const renderer = layerRenderer(project, tiles)
  for (const layer of project.layers) {
    const { x, y, angle, scale, flipX, flipY } = layer.transform
    context.save()
    context.translate(x, y)
    context.rotate(angle * Math.PI / 180)
    context.scale(scale * (flipX ? -1 : 1), scale * (flipY ? -1 : 1))
    renderer(layer).draw(context)
    context.restore()
  }
  context.restore()
}
