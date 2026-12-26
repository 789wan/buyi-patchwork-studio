import { loadReference, maxReferenceChars } from './reference'
import { CLOTH_SHAPES, type ClothShape } from '../geometry/cloth'
import { builtinTiles, motifs as builtinMotifs, textiles as builtinTextiles } from '../assets/catalog'
import { DEFAULT_MM_PER_UNIT, isPatch, LIMITS, PRESENTATION_MODES, STITCH_NAMES, type ClothFill, type CheckSettings, type EdgeFinish, type Layer, type Motif, type Project, type StitchKind, type Textile, type VectorStroke, type ModeSettings, type PresentationMode, type EmbroiderySettings, type EmbroideryRole } from '../editor/model'
import { embroideryGeometry } from '../geometry/embroidery'
import { switchPresentation, textileDependencies } from '../editor/presentation'
import { prepareLine, prepareMotif } from '../geometry/paths'
import { drawDesk } from '../render/clothSurface'
import { drawProject, type Tiles } from '../render/draw'

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('工程文件中的数据结构无效。')
  return value as Record<string, unknown>
}

function list(value: unknown, max: number) {
  if (!Array.isArray(value) || value.length > max) throw new Error('工程文件的对象数量超出范围。')
  return value as unknown[]
}

function word(value: unknown, max = 90) {
  if (typeof value !== 'string' || value.length > max || !value.trim()) throw new Error('工程文件的文本字段无效。')
  return value
}

function number(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error('工程文件中有超出范围的设置。')
  }
  return value
}

function boolean(value: unknown) {
  if (typeof value !== 'boolean') throw new Error('工程文件的镜像设置无效。')
  return value
}

function color(value: unknown) {
  const hex = word(value, 7)
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error('工程文件的颜色无效。')
  return hex
}

function materialFill(value: unknown): ClothFill | undefined {
  if (value === undefined || value === 'solid' || value === 'burlap') return value
  throw new Error('工程包含无效的布料填充方式。')
}

function readCheck(raw: unknown): CheckSettings | undefined {
  if (raw === undefined) return undefined
  const value=object(raw), seed=number(value.seed,0,2147483647)
  if (!Number.isInteger(seed)) throw new Error('格纹纹理编号无效。')
  return {color:color(value.color),background:color(value.background),seed}
}

function unique<T extends { id: string }>(values: T[]) {
  const result = new Set(values.map(({ id }) => id))
  if (result.size !== values.length) throw new Error('工程文件包含重复的对象编号。')
  return result
}

function pngTile(value: unknown) {
  const uri = word(value, LIMITS.tileChars)
  if (!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(uri)) throw new Error('工程文件中的布纹图片无效。')
  const bytes = atob(uri.slice(22, 22 + 32))
  if (bytes.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || bytes.slice(12, 16) !== 'IHDR') throw new Error('工程中的布纹不是 PNG。')
  const dimension = (offset: number) => new DataView(Uint8Array.from(bytes, (char) => char.charCodeAt(0)).buffer).getUint32(offset)
  number(dimension(16), 1, LIMITS.tilePixels)
  number(dimension(20), 1, LIMITS.tilePixels)
  return uri
}

function readFinish(raw: unknown): EdgeFinish | undefined {
  if (raw === undefined) return undefined
  const value = object(raw), stitch = object(value.stitch)
  const mode = value.mode
  if (mode !== 'blanket' && mode !== 'wrap' && mode !== 'sewn') throw new Error('底布收边方式无效。')
  if (typeof stitch.kind !== 'string' || !Object.hasOwn(STITCH_NAMES, stitch.kind)) throw new Error('底布收边针法无效。')
  return { mode, stitch: {
    kind: stitch.kind as StitchKind, color: color(stitch.color),
    width: number(stitch.width, LIMITS.strokeWidth.min, LIMITS.strokeWidth.max),
    length: number(stitch.length, LIMITS.stitchLength.min, LIMITS.stitchLength.max),
    gap: number(stitch.gap, LIMITS.stitchGap.min, LIMITS.stitchGap.max),
    inset: number(stitch.inset, LIMITS.stitchInset.min, LIMITS.stitchInset.max),
  } }
}

export function readModel(raw: unknown): Project {
  const document = object(raw)
  if (![1, 2, 3, 4, 5, 6, 7].includes(Number(document.schemaVersion)) || typeof document.schemaVersion !== 'number') throw new Error('这个工程文件的版本暂不受支持。')
  const paper = object(document.artboard)
  const width = number(paper.width, Number.MIN_VALUE, LIMITS.artboard)
  const height = number(paper.height, Number.MIN_VALUE, LIMITS.artboard)
  const { sizeUnit } = paper
  if (sizeUnit !== undefined && sizeUnit !== 'cm' && sizeUnit !== 'mm' && sizeUnit !== 'inch') throw new Error('作品尺寸单位无效。')
  const motifs = list(document.motifs, LIMITS.motifs).map((item): Motif => {
    const value = object(item), fillRule = value.fillRule
    if (fillRule !== 'evenodd' && fillRule !== 'nonzero') throw new Error('工程中的填充规则无效。')
    const motif = { id: word(value.id, 100), name: word(value.name), path: word(value.path, LIMITS.pathChars), fillRule } as const
    prepareMotif(motif)
    return motif
  })
  const textiles = list(document.textiles, LIMITS.textiles).map((item): Textile => {
    const value = object(item)
    const tile = pngTile(value.tile)
    return { id: word(value.id, 100), name: word(value.name), tile, imported: value.imported === true ? true : undefined,
      check: value.check === undefined ? builtinTextiles.find(item=>item.tile===tile)?.check : readCheck(value.check),
      representativeColor: value.representativeColor === undefined ? builtinTextiles.find(item => item.tile === tile)?.representativeColor : color(value.representativeColor) }
  })
  const motifIds = unique(motifs), textileIds = unique(textiles)
  const legacy = document.schemaVersion === 1
  const layers = list(legacy ? document.patches : document.layers, LIMITS.layers).map((item): Layer => {
    const value = object(item)
    if (value.type !== undefined && value.type !== 'stitch-line') throw new Error('工程包含不支持的图层类型。')
    const transform = object(value.transform)
    const stitch = object(value.stitch)
    const common = {
      id: word(value.id, 100), name: word(value.name),
      groupId: value.groupId === undefined ? undefined : word(value.groupId, 100),
      opacity: value.opacity === undefined ? undefined : number(value.opacity,0,1),
      vectorStroke: readVectorStroke(value.vectorStroke),
      presentation: readPresentation(value.presentation),
      modeSettings: readModeSettings(value.modeSettings, textileIds),
      embroidery: readEmbroidery(value.embroidery),
      transform: {
        x: number(transform.x, -32768, 32768), y: number(transform.y, -32768, 32768),
        scale: number(transform.scale, LIMITS.scale.min, LIMITS.scale.max), angle: number(transform.angle, -360, 360),
        flipX: boolean(transform.flipX), flipY: boolean(transform.flipY),
      },
    }
    const thread = {
      enabled: stitch.enabled === undefined ? undefined : boolean(stitch.enabled),
      color: color(stitch.color),
      width: number(stitch.width, LIMITS.strokeWidth.min, LIMITS.strokeWidth.max),
      length: number(stitch.length, LIMITS.stitchLength.min, LIMITS.stitchLength.max),
      gap: number(stitch.gap, LIMITS.stitchGap.min, LIMITS.stitchGap.max),
    }
    if (!legacy && value.type === 'stitch-line') {
      if (typeof stitch.kind !== 'string' || !Object.hasOwn(STITCH_NAMES, stitch.kind)) throw new Error('线绣针法无效。')
      const geometry = { path: word(object(value.geometry).path, LIMITS.pathChars) }
      prepareLine(geometry)
      return { ...common, type: 'stitch-line', geometry, stitch: { ...thread, kind: stitch.kind as StitchKind } }
    }
    const fabric = object(value.fabric)
    const motifId = word(value.motifId, 100), textileId = word(fabric.textileId, 100)
    if (!motifIds.has(motifId) || !textileIds.has(textileId)) throw new Error('工程缺少布片使用的素材。')
    if (typeof stitch.kind !== 'string' || !Object.hasOwn(STITCH_NAMES, stitch.kind)) throw new Error('工程中的针法无效。')
    return {
      ...common, motifId,
      vectorFill: value.vectorFill === undefined ? undefined : boolean(value.vectorFill),
      fabric: {
        textileId, check: readCheck(fabric.check),
        scale: number(fabric.scale, LIMITS.textureScale.min, LIMITS.textureScale.max),
        angle: number(fabric.angle, -180, 180),
        offsetX: fabric.offsetX === undefined ? undefined : number(fabric.offsetX, -32768, 32768),
        offsetY: fabric.offsetY === undefined ? undefined : number(fabric.offsetY, -32768, 32768),
        fill: materialFill(fabric.fill),
        color: fabric.color === undefined ? undefined : color(fabric.color),
      },
      stitch: {
        ...thread, kind: stitch.kind as StitchKind,
        inset: stitch.inset === undefined ? 0 : number(stitch.inset, LIMITS.stitchInset.min, LIMITS.stitchInset.max),
      },
    }
  })
  layers.forEach((layer, index) => {
    if (layer.presentation && !layer.modeSettings?.[layer.presentation]) {
      layers[index] = switchPresentation({ ...layer, presentation: undefined }, layer.presentation, textiles)
    }
  })
  unique(layers)
  const groups = document.groups === undefined ? undefined : list(document.groups, LIMITS.layers).map(item => {
    const group = object(item)
    return { id: word(group.id, 100), name: word(group.name),
      parentId: group.parentId === undefined ? undefined : word(group.parentId, 100) }
  })
  const groupIds = unique(groups ?? [])
  if (layers.some(layer => layer.groupId && !groupIds.has(layer.groupId))) throw new Error('工程缺少图层所属编组。')
  for (const group of groups ?? []) {
    const ancestors = new Set([group.id])
    let parentId = group.parentId
    while (parentId) {
      if (!groupIds.has(parentId) || ancestors.has(parentId)) throw new Error('编组关系无效或存在循环。')
      ancestors.add(parentId)
      parentId = groups!.find(item => item.id === parentId)!.parentId
    }
    const positions = layers.flatMap((layer, index) => {
      let id = layer.groupId
      while (id) {
        if (id === group.id) return [index]
        id = groups!.find(item => item.id === id)?.parentId
      }
      return []
    })
    if (!positions.length || positions.at(-1)! - positions[0] + 1 !== positions.length) throw new Error('编组必须包含连续叠放的图层。')
  }
  const textileId = paper.textileId === undefined ? undefined : word(paper.textileId, 100)
  if (textileId && !textileIds.has(textileId)) throw new Error('工程缺少所选底布。')
  const { shape, edge } = paper
  if (shape !== undefined && (typeof shape !== 'string' || !Object.hasOwn(CLOTH_SHAPES, shape))) throw new Error('工程包含无效的布形。')
  if (edge !== undefined && edge !== 'frayed' && edge !== 'clean') throw new Error('工程包含无效的布边。')
  const artboard: Project['artboard'] = {
    sizeUnit, sizeRatioLocked: paper.sizeRatioLocked === undefined ? undefined : boolean(paper.sizeRatioLocked),
    mmPerUnit: paper.mmPerUnit === undefined ? DEFAULT_MM_PER_UNIT : number(paper.mmPerUnit, .000001, 1000),
    width, height, background: color(paper.background), textileId, shape: shape as ClothShape | undefined, edge,
    deskColor: paper.deskColor === undefined ? undefined : color(paper.deskColor),
    fill: materialFill(paper.fill), finish: readFinish(paper.finish),
    textureScale: paper.textureScale === undefined ? undefined : number(paper.textureScale, LIMITS.textureScale.min, LIMITS.textureScale.max),
  }
  return { schemaVersion: 7, artboard, motifs, textiles, layers, groups }
}

function readPresentation(raw: unknown): PresentationMode | undefined {
  if (raw === undefined) return undefined
  if (!PRESENTATION_MODES.includes(raw as PresentationMode)) throw new Error('表现形式无效。')
  return raw as PresentationMode
}

function readModeSettings(raw: unknown, textileIds: Set<string>) {
  if (raw === undefined) return undefined
  const value = object(raw)
  const result: Partial<Record<PresentationMode, ModeSettings>> = {}
  for (const [key, settings] of Object.entries(value)) {
    const mode = readPresentation(key)!
    const source = object(settings), stitch = object(source.stitch)
    if (typeof stitch.kind !== 'string' || !Object.hasOwn(STITCH_NAMES, stitch.kind)) throw new Error('表现形式的针法无效。')
    const fabric = source.fabric === undefined ? undefined : object(source.fabric)
    const textileId = fabric ? word(fabric.textileId, 100) : undefined
    if (textileId && !textileIds.has(textileId)) throw new Error('表现形式缺少布料资源。')
    result[mode] = {
      fabric: fabric ? { textileId: textileId!, fill: materialFill(fabric.fill), check: readCheck(fabric.check),
        color: fabric.color === undefined ? undefined : color(fabric.color),
        scale: number(fabric.scale, LIMITS.textureScale.min, LIMITS.textureScale.max), angle: number(fabric.angle, -180, 180),
        offsetX: fabric.offsetX === undefined ? undefined : number(fabric.offsetX, -32768, 32768),
        offsetY: fabric.offsetY === undefined ? undefined : number(fabric.offsetY, -32768, 32768) } : undefined,
      stitch: { kind: stitch.kind as StitchKind, color: color(stitch.color),
        enabled: stitch.enabled === undefined ? undefined : boolean(stitch.enabled),
        width: number(stitch.width, LIMITS.strokeWidth.min, LIMITS.strokeWidth.max),
        length: number(stitch.length, LIMITS.stitchLength.min, LIMITS.stitchLength.max),
        gap: number(stitch.gap, LIMITS.stitchGap.min, LIMITS.stitchGap.max),
        inset: number(stitch.inset, LIMITS.stitchInset.min, LIMITS.stitchInset.max) },
    }
  }
  return result
}

function readEmbroidery(raw: unknown): EmbroiderySettings | undefined {
  if (raw === undefined) return undefined
  const value = object(raw)
  if(value.lettering !== undefined && value.lettering !== 'single-line')throw new Error('绣字类型无效。')
  const role = (raw: unknown): EmbroideryRole => {
    if (!['outline', 'decoration', 'open', 'auxiliary'].includes(String(raw))) throw new Error('针迹路径用途无效。')
    return raw as EmbroideryRole
  }
  if (value.occlusion !== undefined && value.occlusion !== 'visible' && value.occlusion !== 'all') throw new Error('遮挡轮廓设置无效。')
  const paths = value.paths === undefined ? undefined : list(value.paths, LIMITS.contours).map(raw => {
    const path = object(raw)
    if (path.fillRule !== 'nonzero' && path.fillRule !== 'evenodd') throw new Error('针迹路径填充规则无效。')
    const entry = { id: word(path.id, 100), name: word(path.name), path: word(path.path, LIMITS.pathChars),
      closed: boolean(path.closed), fillRule: path.fillRule as CanvasFillRule, role: role(path.role), enabled: boolean(path.enabled) }
    embroideryGeometry(entry)
    return entry
  })
  if (paths) {
    unique(paths)
    if (paths.reduce((sum, path) => sum + path.path.length, 0) > LIMITS.pathChars) throw new Error('专用针迹路径过大。')
  }
  return { lettering: value.lettering as 'single-line' | undefined, role: value.role === undefined ? undefined : role(value.role),
    enabled: value.enabled === undefined ? undefined : boolean(value.enabled),
    occlusion: value.occlusion as 'visible' | 'all' | undefined, color: value.color === undefined ? undefined : color(value.color), paths }
}

function readVectorStroke(raw: unknown): VectorStroke | undefined {
  if (raw === undefined) return undefined
  const value = object(raw)
  if (!['butt', 'round', 'square'].includes(String(value.lineCap)) || !['miter', 'round', 'bevel'].includes(String(value.lineJoin))) throw new Error('SVG 线条端点或转角无效。')
  return { color: color(value.color), width: number(value.width, .001, 2048),
    lineCap: value.lineCap as CanvasLineCap, lineJoin: value.lineJoin as CanvasLineJoin, miterLimit: number(value.miterLimit, 1, 1000) }
}

export async function loadProjectTiles(project: Project) {
  const tiles = new Map(builtinTiles)
  await Promise.all(project.textiles.map(async ({ tile }) => {
    if (tiles.has(tile)) return
    const image = new Image()
    image.src = tile
    try { await image.decode() } catch { throw new Error('工程中的布纹图片损坏。') }
    tiles.set(tile, image)
  }))
  return tiles
}

export async function readProject(file: File) {
  if (file.size > LIMITS.projectBytes + maxReferenceChars) throw new Error('工程文件太大，无法打开。')
  let raw: unknown
  try { raw = JSON.parse(await file.text()) } catch { throw new Error('工程文件不是有效的 JSON。') }
  const project = readModel(raw)
  const source = object(raw).reference
  if (source !== undefined) {
    if(import.meta.env.BUYI_FREE===true) throw Error('当前版本不支持带底稿的作品。')
    const ref = object(source)
    const asset = { png: word(object(ref.asset).png, maxReferenceChars) }
    project.reference = {
      asset, x: number(ref.x,-LIMITS.artboard,LIMITS.artboard), y: number(ref.y,-LIMITS.artboard,LIMITS.artboard),
      width: number(ref.width,Number.MIN_VALUE,LIMITS.artboard), scale: number(ref.scale,.05,5),
      angle: number(ref.angle,-180,180), opacity: number(ref.opacity,0,1),
      locked: boolean(ref.locked), visible: boolean(ref.visible),
    }
    await loadReference(asset)
  }
  const tiles = await loadProjectTiles(project)
  const missingMotifs = builtinMotifs.filter(({ id }) => !project.motifs.some((motif) => motif.id === id))
  const missingTextiles = builtinTextiles.filter(({ id }) => !project.textiles.some((textile) => textile.id === id))
  return {
    project: {
      ...project,
      motifs: [...project.motifs, ...missingMotifs].slice(0, LIMITS.motifs),
      textiles: [...project.textiles, ...missingTextiles].slice(0, LIMITS.textiles),
    },
    tiles,
  }
}

export function saveBlob(blob: Blob, filename: string) {
  const address = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = address
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(address), 1000)
}

export function projectBlob(project: Project) {
  const patches = project.layers.filter(isPatch)
  const motifs = new Set(patches.map(({ motifId }) => motifId))
  const textiles = textileDependencies(project.layers)
  if (project.artboard.textileId) textiles.add(project.artboard.textileId)
  const portable = {
    ...project,
    motifs: project.motifs.filter(({ id }) => motifs.has(id)),
    textiles: project.textiles.filter(({ id, imported }) => imported || textiles.has(id)),
  }
  const blob = new Blob([JSON.stringify(portable)], { type: 'application/json' })
  if (blob.size > LIMITS.projectBytes + maxReferenceChars) throw new Error('工程过大，请缩小图片后保存。')
  return blob
}

export function saveProject(project: Project) {
  saveBlob(projectBlob(project), '布间作品.patchwork.json')
}

export async function renderPng(project: Project, tiles: Tiles, withDesk = false) {
  const canvas = document.createElement('canvas')
  const margin = withDesk ? Math.max(12, Math.round(Math.min(project.artboard.width, project.artboard.height) * .06)) : 0
  const width = project.artboard.width + 2 * margin
  const height = project.artboard.height + 2 * margin
  const scale = Math.min(1, 8192 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)))
  canvas.width = Math.max(1, Math.ceil(width * scale))
  canvas.height = Math.max(1, Math.ceil(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建 PNG 画布。')
  context.scale(scale, scale)
  if (withDesk) {
    drawDesk(context, width, height, project.artboard.deskColor)
    context.translate(margin, margin)
  }
  drawProject(context, project, tiles, withDesk)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('无法生成 PNG 图像。')
  return blob
}

export async function exportPng(project: Project, tiles: Tiles, withDesk = false) {
  const blob = await renderPng(project, tiles, withDesk)
  saveBlob(blob, withDesk ? '布间作品-桌面场景.png' : '布间作品-布片.png')
}
