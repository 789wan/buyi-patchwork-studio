import {useUpgrade} from '../xhs/Upgrade'
import { WorkTools } from '../xhs/WorkTools'
import { Viewport } from '../xhs/Viewport'
import { Fragment } from 'react'
import { ArtworkSizeFields } from './ArtworkSizeFields'
import { ActualSizeFields } from './ActualSizeFields'
import { PaperPanel } from './PaperPanel'
import { mmPerUnit, mmText, physicalSize, resizeArtwork, unitMM } from '../editor/physical'
import { paperOutline } from '../geometry/paperPattern'
import { makeLettering, type LetteringOptions } from '../geometry/lettering'
import { LetteringPanel } from './LetteringPanel'
import { useEffect, useMemo, useReducer, useRef, useState, type ChangeEvent } from 'react'
import { makeLetters } from '../assets/letters'
import { builtinTiles, motifs as catalog, textiles as builtinTextiles } from '../assets/catalog'
import { EditorCanvas } from '../canvas/EditorCanvas'
import { ShapePicker } from './ShapePicker'
import { geometricPatch, geometricLine, SHAPE_NAMES, type DrawingShape, type ShapeOutline } from '../geometry/shapes'
import { historyReducer, startHistory } from '../editor/history'
import {
  defaultArtboard, defaultLineBrush, isLettering, isPatch, isStitchedLine, LIMITS, makePatch, patchMaterials, newId, STITCH_DEFAULTS, STITCH_KINDS,
  type Artboard, type EdgeFinish, type FabricSettings, type Layer, type LineStitchSettings, type Motif, type Project, type StitchSettings, type StitchKind, type Transform,
  type LayerGroup, type VectorStroke, type EmbroiderySettings, type PresentationMode,
} from '../editor/model'
import { clothOutline, CLOTH_SHAPES, type ClothShape } from '../geometry/cloth'
import { handDrawnLine, handDrawnPatch, type DrawPoint } from '../geometry/drawing'
import { exportPng, readProject, saveProject } from '../io/project'
import { importReference, referenceBounds } from '../io/reference'
import type { Reference } from '../editor/model'
import { readSvg } from '../io/svg'
import { importTextile } from '../io/textile'
import type { Tiles } from '../render/draw'
import { Slider, StitchPicker, ThreadControls, Tool, units } from './Controls'
import { Icon, type IconName } from './Icon'
import { defaultDeskColor, deskTexture } from '../render/clothSurface'
import { DeskColorInput } from './DeskColorInput'
import { FabricPicker } from './FabricPicker'
import { InspirationPanel } from './InspirationPanel'
import { resourceTextile } from '../resources/library'
import { resourceTemplate } from '../resources/patterns'
import type { Resource } from '../resources/types'
import { createTemplate, instantiateTemplate, parseTemplate, saveTemplate, templatePreview, type PatternTemplate } from '../io/template'
import { expandSelection, layerBounds, rootGroup, usedGroups } from '../editor/groups'
import { editModeFabric, editModeStitch, presentationFabric, presentationStitch, switchPresentation } from '../editor/presentation'
import { PresentationControls } from './PresentationControls'
import { DesignerPanel } from './DesignerPanel'

const free = import.meta.env.BUYI_FREE === true
const stitches:readonly StitchKind[]=import.meta.env.BUYI_STITCHES || STITCH_KINDS
const xhs = import.meta.env.MODE === 'xhs'
const Board = xhs ? Viewport : Fragment
const artwork: Project = { schemaVersion: 7, artboard: defaultArtboard, motifs: catalog, textiles: builtinTextiles, layers: [] }

function withLayers(project: Project, layers: Layer[]): Project {
  const used = new Set(layers.filter(isPatch).map(({ motifId }) => motifId))
  const motifs = project.motifs.filter((motif) =>
    used.has(motif.id) || catalog.some((builtIn) => builtIn.id === motif.id && builtIn.path === motif.path))
  return { ...project, layers, motifs, groups: usedGroups(project.groups, layers) }
}
const boardRatios = [
  ['1:1', 900, 900], ['5:4', 900, 720], ['4:3', 960, 720], ['3:4', 720, 960],
  ['16:9', 1120, 630], ['9:16', 630, 1120],
] as const
const percentage = (value: number) => `${Math.round(value * 100)}%`
const degrees = (value: number) => `${value}°`
const deskColors = [['烟粉', '#dfc2c3'], ['燕麦', '#d5c5ac'], ['鼠尾草', '#aab69e'], ['雾蓝', '#a5b8c5'], ['丁香', '#bcb0c7'], ['炭灰', '#535359']] as const
type Panel = 'import' | 'desk' | 'assets' | 'backing' | 'layers' | 'settings' | 'designer' | 'lettering' | 'paper'
const panelTitles: Record<Panel, string> = { import: '导入图案', desk: '桌面背景', assets: '灵感', backing: '画板与底布', layers: '图层', settings: '属性', designer: '设计师资源制作', lettering: '文字刺绣', paper: '纸样导出' }
type DrawingMode = 'select' | 'patch' | 'line'

export function App() {
  const upgrade=useUpgrade()
  const designerMode = !xhs && window.location.hash === '#designer'
  const [history, dispatch] = useReducer(historyReducer, artwork, startHistory)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const select = (id: string | null) => setSelectedIds(id ? [id] : [])
  const [tiles, setTiles] = useState<Tiles>(builtinTiles)
  const [boardKey, resetBoard] = useReducer((key:number)=>key+1, 0)
  const [viewScale, setViewScale] = useState(1)
  const [mode, setMode] = useState<DrawingMode>('select')
  const [brush, setBrush] = useState(defaultLineBrush)
  const [lettering,setLettering]=useState<LetteringOptions>({text:'',size:80,color:defaultLineBrush.color})
  const [letteringBusy,setLetteringBusy]=useState(false)
  const [smoothing, setSmoothing] = useState({ patch: 60, line: 60 })
  const [shapes, setShapes] = useState<{patch: DrawingShape; line: DrawingShape}>({patch:'freehand',line:'freehand'})
  const [rounding, setRounding] = useState({patch:20,line:20})
  const [patchBrush, setPatchBrush] = useState(() => patchMaterials('brick'))
  const [panel, setPanel] = useState<Panel | null>(null)
  const panelHeading = useRef<HTMLHeadingElement>(null)
  const panelTrigger = useRef<HTMLButtonElement | null>(null)
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const exportMenu = useRef<HTMLDetailsElement>(null)
  const referenceInput = useRef<HTMLInputElement>(null)
  const vectorInput = useRef<HTMLInputElement>(null)
  const svgInput = useRef<HTMLInputElement>(null)
  const patternSvgInput = useRef<HTMLInputElement>(null)
  const templateInput = useRef<HTMLInputElement>(null)
  const projectInput = useRef<HTMLInputElement>(null)
  const version = useRef(0)
  const project = history.preview ?? history.present
  const reference = project.reference
  const movingReference = !free && panel === 'import' && mode === 'select' && reference?.visible && !reference.locked
  const deskColor = project.artboard.deskColor ?? defaultDeskColor
  const [r, g, b] = [1, 3, 5].map(i => parseInt(deskColor.slice(i, i + 2), 16))
  const darkDesk = .2126 * r + .7152 * g + .0722 * b < 124
  const selected = project.layers.filter(({ id }) => selectedIds.includes(id))
  const firstGroup = selected.length ? rootGroup(project, selected[0]) : undefined
  const selectedGroup = firstGroup && selected.every(layer => rootGroup(project, layer)?.id === firstGroup.id) &&
    project.layers.filter(layer => rootGroup(project, layer)?.id === firstGroup.id).length === selected.length ? firstGroup : undefined
  const active = selected.length === 1 ? selected[0] : undefined
  const activeIndex = active && !active.groupId ? project.layers.indexOf(active) : selectedGroup ? project.layers.indexOf(selected[0]) : -1
  const selectionEnd = activeIndex < 0 ? -1 : Math.max(...selected.map(layer => project.layers.indexOf(layer)))
  const activePatch = active && !isStitchedLine(active) ? active : undefined
  const activeLine = active && isStitchedLine(active) ? active : undefined
  const threadSelection = mode === 'select' && selected.length > 0 && selected.every(layer => isStitchedLine(layer) || layer.presentation === 'thread')
  const letteringSelection = mode === 'select' && selected.length > 0 && selected.every(isLettering)
  const lineSettings = mode === 'line' ? brush : threadSelection ? presentationStitch(selected[0]) : undefined
  const lineCount = project.layers.filter(layer => isStitchedLine(layer) || layer.presentation === 'thread').length
  const actualBoard = physicalSize(project.artboard)
  const activeOutline = useMemo(()=>activePatch?paperOutline(project,activePatch):undefined,[project,activePatch])
  const activeTextile = project.textiles.find(({ id }) => id === (activePatch ? presentationFabric(activePatch)?.textileId : undefined))

  const brushTextile = project.textiles.find(({ id }) => id === patchBrush.fabric.textileId) ?? project.textiles[0]
  const patchOptions = mode === 'patch' && brushTextile
    ? { fabric: { ...patchBrush.fabric, textileId: brushTextile.id }, stitch: patchBrush.stitch }
    : activePatch ? { ...activePatch, fabric: presentationFabric(activePatch)!, stitch: presentationStitch(activePatch) as StitchSettings } : undefined
  const materialName = mode === 'patch' ? brushTextile?.name : activeTextile?.name

  useEffect(() => {
    const commit = () => dispatch({ type: 'commitPreview' })
    window.addEventListener('pointerup', commit)
    window.addEventListener('pointercancel', commit)
    return () => {
      window.removeEventListener('pointerup', commit)
      window.removeEventListener('pointercancel', commit)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), notice.error ? 8500 : 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function edit(update: (document: Project) => Project, preview = false) {
    version.current++
    dispatch({ type: 'edit', update, preview })
  }

  function layerEdit(id: string, update: (layer: Layer) => Layer, preview = false) {
    edit((current) => {
      const index = current.layers.findIndex((layer) => layer.id === id)
      if (index === -1) return current
      const next = update(current.layers[index])
      if (next === current.layers[index]) return current
      return { ...current, layers: current.layers.map((item,i)=>i===index?next:item) }
    }, preview)
  }

  function fabricEdit(change: Partial<FabricSettings>, preview = false) {
    if (mode === 'patch') {
      setPatchBrush(current => ({ ...current, fabric: { ...current.fabric, ...change } }))
      return
    }
    if (!activePatch) return
    layerEdit(activePatch.id, (patch) => {
      if (isStitchedLine(patch)) return patch
      const keys = Object.keys(change) as (keyof FabricSettings)[]
      if (keys.every((key) => presentationFabric(patch)![key] === change[key])) return patch
      return editModeFabric(patch, change)
    }, preview)
  }

  function stitchEdit(change: Partial<StitchSettings>, preview = false) {
    if (mode === 'patch') {
      setPatchBrush(current => ({ ...current, stitch: { ...current.stitch, ...change } }))
      return
    }
    if (!activePatch) return
    layerEdit(activePatch.id, (patch) => {
      if (isStitchedLine(patch)) return patch
      const keys = Object.keys(change) as (keyof StitchSettings)[]
      if (keys.every((key) => (presentationStitch(patch) as StitchSettings)[key] === change[key])) return patch
      return editModeStitch(patch, change)
    }, preview)
  }

  function lineEdit(change: Partial<LineStitchSettings>, preview = false) {
    if (mode === 'line') {
      setBrush((current) => ({ ...current, ...change }))
      return
    }
    if(threadSelection && selected.length>1){
      edit(current=>({...current,layers:current.layers.map(layer=>selectedIds.includes(layer.id)?editModeStitch(layer,change):layer)}),preview)
      return
    }
    if (activePatch?.presentation === 'thread') { stitchEdit(change, preview); return }
    if (!activeLine) return
    layerEdit(activeLine.id, (layer) => {
      if (!isStitchedLine(layer)) return layer
      const keys = Object.keys(change) as (keyof LineStitchSettings)[]
      if (keys.every((key) => presentationStitch(layer)[key] === change[key])) return layer
      return editModeStitch(layer, change)
    }, preview)
  }

  function transformLayer(id: string, transform: Transform) {
    layerEdit(id, (patch) => {
      const keys = Object.keys(transform) as (keyof Transform)[]
      return keys.every((key) => patch.transform[key] === transform[key]) ? patch : { ...patch, transform }
    })
  }

  function vectorStrokeEdit(change: Partial<VectorStroke>, preview = false) {
    if (!active?.vectorStroke) return
    layerEdit(active.id, layer => ({ ...layer, vectorStroke: { ...layer.vectorStroke!, ...change } }), preview)
  }

  function changePresentation(next: PresentationMode) {
    edit(current => {
      const layers = current.layers.map(layer => selectedIds.includes(layer.id) ? switchPresentation(layer, next, current.textiles) : layer)
      return layers.every((layer, index) => layer === current.layers[index]) ? current : { ...current, layers }
    })
  }

  function embroideryEdit(change: Partial<EmbroiderySettings>) {
    if (active) layerEdit(active.id, layer => ({ ...layer, embroidery: { ...layer.embroidery, ...change } }))
  }

  function notify(message: string, error = false) { setNotice({ message, error }) }
  function showError(error: unknown) { notify(error instanceof Error ? error.message : '操作未能完成。', true) }
  function commitPreview() { dispatch({ type: 'commitPreview' }) }

  function travel(type: 'undo' | 'redo') {
    version.current++
    dispatch({ type })
  }

  function append(motifs: Motif[], layers: Layer[], nextMode: DrawingMode = 'select', fromDrawing = false, groups: LayerGroup[] = []) {
    if (project.layers.length + layers.length > LIMITS.layers ||
        project.motifs.length + motifs.length > LIMITS.motifs ||
        (project.groups?.length ?? 0) + groups.length > LIMITS.layers) {
      notify('图层或图案数量已达到原型上限。', true)
      return false
    }
    edit((current) => ({ ...current, motifs: [...current.motifs, ...motifs], layers: [...current.layers, ...layers],
      groups: [...(current.groups ?? []), ...groups] }))
    setSelectedIds(layers.map(layer => layer.id))
    setPanel(current => fromDrawing && nextMode === 'select' ? 'settings' : fromDrawing && current === 'settings' ? current : null)
    setMode(nextMode)
    return true
  }

  function addMotif(motif: Motif) {
    const existing = project.motifs.find(({ id }) => id === motif.id)
    const usable = existing && (existing.path !== motif.path || existing.fillRule !== motif.fillRule)
      ? { ...motif, id: newId() }
      : motif
    const textile = activeTextile ?? project.textiles.find(({ id }) => id === resourceTextile(motif.id)) ?? project.textiles[0]
    if (!textile) { notify('工程缺少可用的布料。', true); return }
    const { width, height } = project.artboard
    const offset = ((project.layers.length % 5) - 2) * 12
    const patch = makePatch(usable, textile.id, width / 2 + offset, height / 2 + offset)
    append(existing?.id === usable.id ? [] : [usable], [patch])
  }

  function addLetters(value: string) {
    const letters = makeLetters(value, project.artboard, brush)
    if (!letters.length) { notify('请输入英文字母。'); return false }
    if (letters.length === 1) {
      const letter = letters[0]
      const step = 43 * letter.transform.scale
      const nearby = project.layers.filter(({ name }) => /^绣字 [A-Z]$/.test(name))
      const candidates = Array.from({ length: Math.floor(project.artboard.width / step) }, (_, index) =>
        project.artboard.width / 2 + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * step)
      const position = candidates.find((x) => x > 24 && x < project.artboard.width - 24 &&
        nearby.every(({ transform }) => Math.abs(transform.y - letter.transform.y) > 35 ||
          Math.abs(transform.x - x) > (transform.scale + letter.transform.scale) * 18))
      if (position !== undefined) letter.transform.x = position
    }
    return append([], letters)
  }

  async function addLettering() {
    if(letteringBusy)return
    const token=++version.current
    setLetteringBusy(true)
    try {
      await document.fonts.ready
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      if(version.current!==token)return
      const textile=project.textiles[0]
      if(!textile)throw Error('工程缺少可用布料。')
      const result=makeLettering(lettering,project.artboard,textile.id)
      if(append(result.motifs,result.layers,'select',false,result.groups)){
        setPanel('settings');notify('已生成文字刺绣')
      }
    }catch(error){if(version.current===token)showError(error)}
    finally{setLetteringBusy(false)}
  }

  function setClothShape(shape: ClothShape) {
    edit((current) => (current.artboard.shape ?? 'flat') === shape ? current : {
      ...current, artboard: { ...current.artboard, shape },
    })
  }

  function setClothEdge(edge: 'frayed' | 'clean') {
    edit((current) => (current.artboard.edge ?? 'frayed') === edge ? current : {
      ...current, artboard: { ...current.artboard, edge },
    })
  }

  function editArtboard(change: Partial<Artboard>, preview = false) {
    edit((current) => {
      const keys = Object.keys(change) as (keyof Artboard)[]
      if (keys.every((key) => current.artboard[key] === change[key])) return current
      return { ...current, artboard: { ...current.artboard, ...change } }
    }, preview)
  }

  function setFinish(mode: EdgeFinish['mode'] | undefined) {
    if (mode === project.artboard.finish?.mode) return
    editArtboard({ finish: mode ? {
      mode, stitch: project.artboard.finish?.stitch ?? {
        kind: 'running', color: '#876f60', width: 1.8, length: 10, gap: 3, inset: 5,
      },
    } : undefined })
  }

  function editFinish(change: Partial<StitchSettings>, preview = false) {
    const finish = project.artboard.finish
    if (finish) editArtboard({ finish: { ...finish, stitch: { ...finish.stitch, ...change } } }, preview)
  }

  function resizedContentOutside(next: Project) {
    if (next.artboard.width >= project.artboard.width && next.artboard.height >= project.artboard.height) return false
    // Conservative transformed bounds also cover thread and SVG stroke extents.
    const cloth = clothOutline(next.artboard)
    const context = cloth ? document.createElement('canvas').getContext('2d') : null
    const bounds = next.layers.map(layer => layerBounds(next, [layer]))
    const refBounds = next.reference && referenceBounds(next.reference)
    if (refBounds) bounds.push(refBounds)
    return bounds.some(b => [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].some(([x,y]) =>
      x < 0 || y < 0 || x > next.artboard.width || y > next.artboard.height || (cloth && context && !context.isPointInPath(cloth.path,x,y))))
  }

  function applyArtworkSize(widthMM: number, heightMM: number) {
    const next = resizeArtwork(project, widthMM, heightMM)
    if (next === project) return
    const outside = resizedContentOutside(next)
    edit(current => resizeArtwork(current, widthMM, heightMM))
    notify(outside ? '尺寸已应用，部分元素或底稿可能超出底布边界；内容已保留，可撤销或调整位置。' : '作品尺寸已应用，已有元素保持实际大小。', outside)
  }

  function setRatio(width: number, height: number) {
    const dx = (width - project.artboard.width) / 2, dy = (height - project.artboard.height) / 2
    if (!dx && !dy) return
    // Keep the existing preset behaviour: centre the composition without scaling its elements.
    const next = { ...project, artboard: { ...project.artboard, width, height },
      layers: project.layers.map(layer => ({ ...layer, transform: { ...layer.transform, x: layer.transform.x + dx, y: layer.transform.y + dy } })) }
    const outside = resizedContentOutside(next)
    edit(() => next)
    if (outside) notify('画布比例已应用，部分元素或底稿可能超出底布边界；内容已保留。', true)
  }

  async function addTextile(file: File, target: 'backing' | 'brush' | { patchId: string } = 'backing') {
    if (project.textiles.length >= LIMITS.textiles) {
      notify('工程的布料素材已满。', true)
      return
    }
    const token = ++version.current
    try {
      const { textile, surface } = await importTextile(file)
      if (version.current !== token) return
      setTiles((existing) => new Map(existing).set(textile.tile, surface))
      edit((current) => ({
        ...current,
        textiles: [textile, ...current.textiles],
        artboard: target === 'backing' ? { ...current.artboard, textileId: textile.id, fill: undefined } : current.artboard,
        layers: typeof target === 'object' ? current.layers.map((layer) => layer.id === target.patchId && isPatch(layer)
          ? editModeFabric(layer, { textileId: textile.id, fill: undefined, check: undefined }) : layer) : current.layers,
      }))
      if (target === 'brush') setPatchBrush(current => ({ ...current, fabric: { ...current.fabric, textileId: textile.id, fill: undefined, check: undefined } }))
      notify('布料已导入')
    } catch (error) {
      if (version.current === token) showError(error)
    }
  }

  function finishDrawing(points: DrawPoint[], outline?: ShapeOutline) {
    try {
      if (outline) {
        if (mode === 'line' && !outline.closed) {
          append([], [geometricLine(outline,brush)], mode, true)
          return
        }
        const textile=brushTextile ?? project.textiles[0]
        if (!textile) return
        const drawn=geometricPatch(outline,textile.id)
        if (mode === 'line') {
          const stitch={...brush,inset:0}
          const layer={...drawn.patch,name:outline.name+'缝线',stitch,presentation:'thread' as const,embroidery:{role:'outline' as const,occlusion:'all' as const},
            modeSettings:{thread:{fabric:{...drawn.patch.fabric},stitch:{...stitch}}}}
          append([drawn.motif],[layer],mode,true)
        } else {
          append([drawn.motif],[{...drawn.patch,fabric:{...patchBrush.fabric,textileId:textile.id},stitch:{...patchBrush.stitch}}],mode,true)
        }
        return
      }
      if (mode === 'line') {
        const line = handDrawnLine(points, brush, '手绘缝线', smoothing.line)
        if (line) append([], [line], mode, true)
        return
      }
      const textile = brushTextile
      if (!textile) { notify('工程缺少可用的布料。', true); return }
      const drawn = handDrawnPatch(points, textile.id, smoothing.patch)
      if (!drawn) { notify('请画出一圈有面积的布片轮廓。'); return }
      append([drawn.motif], [{ ...drawn.patch, fabric: { ...patchBrush.fabric, textileId: textile.id }, stitch: { ...patchBrush.stitch } }], mode, true)
    } catch (error) { showError(error) }
  }

  function selectForEditing(ids: string[], individual = false) {
    if (!individual) ids = expandSelection(project, ids)
    setMode('select')
    setSelectedIds(ids)
    setPanel(ids.length ? 'settings' : null)
  }

  function selectAll() {
    selectForEditing(project.layers.map(layer => layer.id))
  }

  function copy() {
    if (!selected.length) return
    const groups = usedGroups(project.groups, selected)
    const groupIds = new Map(groups.map(group => [group.id, newId()]))
    const duplicates = selected.map(original => {
      const layer = structuredClone(original)
      const placement = {
        id: newId(), name: `${layer.name.slice(0, 80)} 副本`,
        groupId: layer.groupId ? groupIds.get(layer.groupId) : undefined,
        transform: { ...layer.transform, x: Math.min(32768, layer.transform.x + 24), y: Math.min(32768, layer.transform.y + 24) },
      }
      return isStitchedLine(layer)
        ? { ...layer, ...placement, stitch: { ...layer.stitch } }
        : { ...layer, ...placement, fabric: { ...layer.fabric }, stitch: { ...layer.stitch } }
    })
    append([], duplicates, 'select', false, groups.map(group => ({ ...group, id: groupIds.get(group.id)!,
      parentId: group.parentId ? groupIds.get(group.parentId) : undefined })))
  }

  function remove() {
    if (!selected.length) return
    edit(current => withLayers(current, current.layers.filter(layer => !selectedIds.includes(layer.id))))
    select(null)
  }

  const vectors = mode === 'select' && selected.length > 0 &&
    selected.every(layer => layer.vectorStroke || (isPatch(layer) && layer.vectorFill))
  const vectorScale = vectors ? selected[0].transform.scale : 1

  function resizeVectors(scale: number) {
    const bounds = layerBounds(project, selected)
    const cx = bounds.x + bounds.width/2, cy = bounds.y + bounds.height/2
    const ratio = scale / vectorScale
    edit(current => ({ ...current, layers: current.layers.map(layer => {
      if (!selectedIds.includes(layer.id)) return layer
      const t = layer.transform
      return { ...layer, transform: { ...t,
        scale: Math.max(LIMITS.scale.min, Math.min(LIMITS.scale.max, t.scale * ratio)),
        x: cx + (t.x-cx)*ratio, y: cy + (t.y-cy)*ratio,
      }}
    }) }), true)
  }

  function transformSelection(updates: { id: string; transform: Transform }[]) {
    const changes = new Map(updates.map(update => [update.id, update.transform]))
    edit(current => ({ ...current, layers: current.layers.map(layer => {
      const transform = changes.get(layer.id)
      return transform ? { ...layer, transform } : layer
    }) }))
  }

  function reorder(direction: -1 | 1) {
    if (!active && !selectedGroup) return
    edit((current) => {
      const key = (layer: Layer) => rootGroup(current, layer)?.id ?? layer.id
      const id = selectedGroup?.id ?? active!.id
      const indices = current.layers.flatMap((layer, index) => key(layer) === id ? [index] : [])
      const neighbour = current.layers[direction === 1 ? indices.at(-1)! + 1 : indices[0] - 1]
      if (!neighbour) return current
      const adjacent = key(neighbour)
      const moving = current.layers.filter(layer => key(layer) === id)
      const layers = current.layers.filter(layer => key(layer) !== id)
      const destination = direction === 1 ? layers.findLastIndex(layer => key(layer) === adjacent) + 1
        : layers.findIndex(layer => key(layer) === adjacent)
      layers.splice(destination, 0, ...moving)
      return { ...current, layers }
    })
  }

  function mirror(axis: 'flipX' | 'flipY') {
    if (active) transformLayer(active.id, { ...active.transform, [axis]: !active.transform[axis] })
    else if (selected.length) {
      const bounds = layerBounds(project, selected)
      transformSelection(selected.map(layer => ({ id: layer.id, transform: {
        ...layer.transform, angle: -layer.transform.angle,
        x: axis === 'flipX' ? bounds.x * 2 + bounds.width - layer.transform.x : layer.transform.x,
        y: axis === 'flipY' ? bounds.y * 2 + bounds.height - layer.transform.y : layer.transform.y,
        [axis]: !layer.transform[axis],
      } })))
    }
  }

  function groupSelection() {
    if (selected.length < 2) return
    if ((project.groups?.length ?? 0) >= LIMITS.layers) { notify('编组数量已达到上限。', true); return }
    const indices = selected.map(layer => project.layers.indexOf(layer))
    if (Math.max(...indices) - Math.min(...indices) + 1 !== selected.length) {
      notify('请先调整图层顺序，使待编组图层连续。', true)
      return
    }
    const id = newId()
    const roots = new Set(selected.map(layer => rootGroup(project, layer)?.id).filter(Boolean))
    edit(current => ({ ...current,
      groups: [...(current.groups ?? []).map(group => roots.has(group.id) ? { ...group, parentId: id } : group),
        { id, name: '图案编组' }],
      layers: current.layers.map(layer => selectedIds.includes(layer.id) && !layer.groupId ? { ...layer, groupId: id } : layer),
    }))
  }

  function ungroupSelection() {
    const groups = new Set(usedGroups(project.groups, selected).map(group => group.id))
    edit(current => ({ ...current, groups: current.groups?.filter(group => !groups.has(group.id)),
      layers: current.layers.map(layer => layer.groupId && groups.has(layer.groupId) ? { ...layer, groupId: undefined } : layer) }))
  }

  async function addPattern(template: PatternTemplate) {
    const token = ++version.current
    try {
      const result = await instantiateTemplate(template, project)
      if (version.current !== token) return
      setTiles(current => new Map([...current, ...result.tiles]))
      edit(() => result.project)
      setSelectedIds(result.layers.map(layer => layer.id))
      setMode('select')
      setPanel(null)
    } catch (error) { if (version.current === token) showError(error) }
  }

  function addResourcePattern(resource: Resource) {
    try { void addPattern(resourceTemplate(resource)) } catch (error) { showError(error) }
  }

  async function importTemplate(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    const token = ++version.current
    try {
      if (file.size > LIMITS.projectBytes) throw new Error('图案模板文件太大。')
      const text = await file.text()
      if (version.current === token) await addPattern(parseTemplate(text))
    } catch (error) { if (version.current === token) showError(error) }
  }

  function exportTemplate() {
    try {
      const template = createTemplate(project, selectedIds, selectedGroup ? selectedGroup.name : active?.name ?? '自定义图案')
      template.preview = templatePreview(template, tiles)
      saveTemplate(template)
      notify('图案模板已导出')
    } catch (error) { showError(error) }
  }

  useEffect(() => {
    if (panel) panelHeading.current?.focus({ preventScroll: true })
  }, [panel])

  function togglePanel(next: Panel, trigger: HTMLButtonElement) {
    panelTrigger.current = trigger
    setPanel((current) => current === next ? null : next)
  }

  function closePanel() {
    setPanel(null)
    panelTrigger.current?.focus()
  }

  function useMode(next: DrawingMode, trigger: HTMLButtonElement) {
    panelTrigger.current = trigger
    setMode(next)
    setPanel(next === 'select' ? null : 'settings')
  }

  function blank() {
    edit((current) => current.layers.length || current.reference ? withLayers({...current,reference:undefined}, []) : current)
    select(null)
    setMode('select')
    setPanel(null)
  }

  function updateReference(changes: Partial<Reference>, preview = false) {
    edit(current => {
      const ref = current.reference
      if (!ref || (ref.locked && ['x','y','width','scale','angle'].some(key => key in changes))) return current
      return {...current,reference:{...ref,...changes}}
    }, preview)
  }

  async function addReference(file?:File) {
    if (!file) return
    const token = ++version.current
    try {
      const next = await importReference(file,project.artboard)
      if (token !== version.current) return
      edit(current=>({...current,reference:next}))
      select(null)
      setMode('select')
      setPanel('import')
      notify('底稿已锁定，可直接在上方绘制')
    } catch (error) { if (token === version.current) showError(error) }
  }

  async function importSvg(event: ChangeEvent<HTMLInputElement>, full = false, individual = false) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    const token = ++version.current
    try {
      if (file.size > LIMITS.svgBytes) throw new Error('此 SVG 大于 500 KB。')
      const text = await file.text()
      if (version.current !== token) return
      const textile = activeTextile ?? project.textiles[0]
      if (!textile) throw new Error('工程缺少可用的布料。')
      const imported = readSvg(text, file.name, project.artboard, textile.id, full)
      if (individual) {
        imported.layers.forEach(layer=>{ delete layer.groupId })
        imported.groups = []
      }
      if (append(imported.motifs, imported.layers, 'select', false, imported.groups)) {
        if (individual) setPanel('settings')
        notify(`已添加 ${imported.layers.length} 个矢量图层`)
      }
    } catch (error) {
      if (version.current !== token) return
      if (individual && file.size <= LIMITS.svgBytes &&
          window.confirm((error instanceof Error ? error.message : 'SVG 无法编辑。') +
            '\n是否尝试作为参考底稿导入？' + (reference ? '成功后将替换当前底稿。' : ''))) {
        await addReference(file)
      } else showError(error)
    }
  }

  async function openProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    const token = ++version.current
    try {
      const restored = await readProject(file)
      if (version.current !== token) return
      setTiles(restored.tiles)
      setPatchBrush(patchMaterials(restored.project.textiles.find(t => t.id === 'brick')?.id ?? restored.project.textiles[0]?.id ?? 'brick'))
      dispatch({ type: 'replace', project: restored.project })
      select(restored.project.layers.at(-1)?.id ?? null)
      setMode('select')
      setPanel(null)
      notify('工程已打开')
    } catch (error) {
      if (version.current === token) showError(error)
    }
  }

  function save() {
    commitPreview()
    try { saveProject(project) } catch (error) { showError(error); return }
    notify('工程文件已生成')
  }

  async function output(withDesk: boolean) {
    if (exportMenu.current) exportMenu.current.open = false
    try {
      await exportPng(project, tiles, withDesk)
      notify(withDesk ? '桌面场景已导出' : '布片已导出')
    } catch (error) { showError(error) }
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if(event.isComposing||event.keyCode===229)return
      const key = event.key.toLowerCase()
      if (key === 'escape' && panel) { closePanel(); return }
      if (key === 'escape' && mode !== 'select') { setMode('select'); return }
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, select, textarea, [contenteditable]')) return
      if ((event.metaKey || event.ctrlKey) && key === 'a') {
        event.preventDefault()
        selectAll()
      } else if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(key)) {
        event.preventDefault()
        travel(key === 'y' || event.shiftKey ? 'redo' : 'undo')
      } else if (!event.metaKey && !event.ctrlKey && key === 'delete' && selected.length) {
        event.preventDefault()
        remove()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })

  function panelButton(next: Panel, icon: IconName, label: string) {
    return <button type="button" className="tool" title={label} aria-expanded={panel === next}
      aria-controls={panel === next ? 'work-panel' : undefined}
      onClick={(event) => {
        if (next === 'import') select(null)
        if (next === 'import' || next === 'lettering') setMode('select')
        togglePanel(next, event.currentTarget)
      }}>
      <Icon name={icon} /><span>{label}</span>
    </button>
  }

  return <div className="app" data-dark-desk={darkDesk} style={{ backgroundColor: deskColor, backgroundImage: `url(${deskTexture})` }}>
    <header className="app-header">
      <div className="identity">
        <span className="brand-icon"><Icon name="logo" size={25} /></span>
        <div className="brand"><strong>布间{import.meta.env.BUYI_EDITION==='pro' && <sup>Pro</sup>}</strong><span>PATCHWORK ATELIER</span></div>
        <div className="document-title">作者：守拙</div>
      </div>
      <div className="file-actions">
        <div className="glass action-group">
          <Tool icon="undo" label="撤销" disabled={!history.past.length && !history.preview} onClick={() => travel('undo')} />
          <Tool icon="redo" label="重做" disabled={!history.future.length} onClick={() => travel('redo')} />
          <span className="divider" />
          <Tool icon="frame" label="全选" disabled={!project.layers.length} onClick={selectAll} />
          {xhs ? <WorkTools project={history.present} live={project} tiles={tiles} notify={notify} commit={commitPreview}
            restore={work=>{
              version.current++
              resetBoard()
              const next=work?.project??artwork
              setTiles(work?.tiles??builtinTiles)
              setPatchBrush(patchMaterials(next.textiles.find(t=>t.id==='brick')?.id??next.textiles[0]?.id??'brick'))
              dispatch({type:'replace',project:next})
              select(null)
              setPanel(null)
              setMode('select')
            }}/> : <>
          <Tool icon="newFile" label="新建空白" onClick={blank} />
          <Tool icon="folder" label="打开工程" onClick={() => projectInput.current?.click()} />
          <Tool icon="save" label="保存工程" onClick={save} showLabel />
          </>}
        </div>
        {!xhs && <><details className="export-menu" ref={exportMenu}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.stopPropagation()
              event.currentTarget.open = false
              event.currentTarget.querySelector('summary')?.focus()
            }
          }}>
          <summary className="tool primary"><Icon name="download" />导出 PNG</summary>
          <div className="export-options">
            <button type="button" onClick={() => void output(false)}>布片 PNG <small>外侧透明</small></button>
            <button type="button" onClick={() => void output(true)}>桌面场景 PNG</button>
          </div>
        </details>
        <Tool icon="paper" label="导出纸样" className="glass paper-trigger" showLabel pressed={panel==='paper'} onClick={event=>{setMode('select');togglePanel('paper',event.currentTarget)}}/>
        </>}
      </div>
      {!free && <input type="file" hidden accept={xhs ? "image/png,image/jpeg,image/webp" : ".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"} ref={referenceInput}
        onChange={event=>{void addReference(event.currentTarget.files?.[0]);event.currentTarget.value=''}} />}
      {!xhs && <>
      <input type="file" hidden accept=".svg,image/svg+xml" ref={vectorInput} onChange={event=>void importSvg(event,true,true)} />
      <input type="file" hidden accept=".svg,image/svg+xml" ref={svgInput} onChange={(event) => void importSvg(event)} />
      <input type="file" hidden accept=".svg,image/svg+xml" ref={patternSvgInput} onChange={event => void importSvg(event, true)} />
      <input type="file" hidden accept=".json,application/json" ref={templateInput} onChange={event => void importTemplate(event)} />
      <input type="file" hidden accept=".json,application/json" ref={projectInput} onChange={(event) => void openProject(event)} />
      </>}
    </header>
    <main className="desk" data-panel-open={xhs && !!panel} data-size-panel={panel === 'backing' || panel === 'import'} data-drawing-settings={mode !== 'select' && panel === 'settings'}>
      <nav className="glass tool-rail" aria-label="拼布工具">
        <Tool icon="cursor" label="移动" pressed={mode === 'select'} onClick={event => useMode('select', event.currentTarget)} showLabel />
        <Tool icon="scissors" label={xhs?'布片':'手绘布片'} pressed={mode === 'patch'} onClick={event => useMode('patch', event.currentTarget)} showLabel />
        <Tool icon="needle" label={xhs?'缝线':'手绘缝线'} pressed={mode === 'line'} onClick={event => useMode('line', event.currentTarget)} showLabel />
        <span className="divider" />
        {panelButton('lettering', 'text', '绣字')}
        {free ? <button type="button" className="tool pro-tool" aria-label="图片底稿 · 高级版" title="图片底稿 · 高级版" onClick={()=>upgrade.open('图片底稿')}><Icon name="upload"/><span>底稿 <small className="pro-mark">PRO</small></span></button> : panelButton('import','upload',xhs?'底稿':'导入图案')}
        {panelButton('assets', 'shapes', '灵感')}
        {panelButton('backing', 'cloth', '底布')}
        {panelButton('layers', 'layers', '图层')}
        {panelButton('settings', 'settings', '属性')}
        {designerMode && panelButton('designer', 'settings', '设计师')}
      </nav>
      <section className="work-area" aria-label="画布工作区">
        <div className="board-space" onPointerDownCapture={event => {
          if (movingReference) return
          if (mode === 'select' && event.target instanceof HTMLCanvasElement) return
          if (mode === 'select' || panel !== 'settings') setPanel(null)
        }}>
          <Board key={boardKey}><EditorCanvas moveReference={movingReference ? (x,y)=>updateReference({x,y},true) : undefined} project={project} tiles={tiles} selected={selectedIds} mode={mode} brush={brush} shape={mode === 'select' ? 'freehand' : shapes[mode]} rounding={mode === 'select' ? 20 : rounding[mode]} onDraw={finishDrawing}
            onSelect={selectForEditing} onSelectAll={selectAll} onTransform={transformSelection} onScale={setViewScale} /></Board>

        </div>
        <div className="context-bar">
          {selected.length > 0 && mode === 'select' ? <div className="glass selection-tools">
            <span className="selected-name">{selectedGroup ? selectedGroup.name : active?.name ?? `已选 ${selected.length} 个图层`}</span>
            <Tool icon="copy" label="复制" onClick={copy} />
            <Tool icon="flipX" label="水平镜像" onClick={() => mirror('flipX')} />
            <Tool icon="flipY" label="垂直镜像" onClick={() => mirror('flipY')} />
            <button type="button" className="tool" disabled={selected.length < 2} onClick={groupSelection}>编组</button>
            <button type="button" className="tool" disabled={!selected.some(layer => layer.groupId)} onClick={ungroupSelection}>解组</button>
            {!xhs && <Tool icon="save" label="导出图案模板 JSON" onClick={exportTemplate} />}
            <Tool icon="trash" label="删除" onClick={remove} />
          </div> : <p className="glass mode-hint"><Icon name={mode === 'line' ? 'needle' : mode === 'patch' ? 'scissors' : 'cursor'} size={15} />
            {mode !== 'select' && shapes[mode] !== 'freehand' ? `拖动绘制${SHAPE_NAMES[shapes[mode]]}${xhs ? '' : '，Esc 取消'}` : mode === 'line' ? '拖动走针，松开后可继续下一笔' : mode === 'patch' ? '拖动描出布片轮廓，松开自动闭合' : xhs ? '轻点查看属性，双指缩放或移动画板' : '单击查看属性，空白处拖动框选，右键全选'}
          </p>}
        </div>
        <footer className="canvas-footer">
          <div className="desk-info"><button className="desk-color-trigger" type="button" aria-label="桌面背景" aria-expanded={panel === 'desk'}
            onClick={(event) => togglePanel('desk', event.currentTarget)}><i style={{ backgroundColor: deskColor }} />桌面色</button>
          <span><Icon name="frame" size={15} />{mmText(actualBoard.width / unitMM[project.artboard.sizeUnit ?? 'cm'])} × {mmText(actualBoard.height / unitMM[project.artboard.sizeUnit ?? 'cm'])} {project.artboard.sizeUnit ?? 'cm'}</span></div>
          <span>{project.layers.length - lineCount} 片布片 · {lineCount} 笔线绣{!xhs && ' · '+percentage(viewScale)}</span>
        </footer>
      </section>
      {panel && <aside id="work-panel" className="glass work-panel" aria-labelledby="panel-title">
        <div className="panel-head">
          <h2 id="panel-title" ref={panelHeading} tabIndex={-1}>{panel === 'settings' ? (mode === 'line' ? '绣线画笔' : mode === 'patch' ? '手绘布片设置' : threadSelection ? '线绣属性' : activePatch ? '布片属性' : '图层属性') : xhs && panel==='import' ? '图片底稿' : panelTitles[panel]}</h2>
          <Tool icon="close" label="关闭面板" onClick={closePanel} />
        </div>
        <div className="panel-body" key={panel === 'settings' && mode === 'select' ? active?.id ?? panel : panel}>
          {!free && panel === 'import' && <section className="cloth-settings import-panel">
            <Tool icon="upload" label={reference ? '替换参考底稿' : '导入参考底稿'} showLabel onClick={()=>referenceInput.current?.click()} />
            <p className="quiet">PNG、JPG、WebP{!xhs && " 或 SVG"}，仅随工程保存，不出现在作品中。</p>
            <div className="reference-actions" role="group" aria-label="底稿操作">
              <Tool icon={reference?.locked ? 'lock' : 'unlock'} label={reference?.locked ? '解锁底稿' : '锁定底稿'}
                showLabel pressed={reference?.locked ?? false} disabled={!reference} onClick={()=>reference && updateReference({locked:!reference.locked})}/>
              <Tool icon={reference?.visible === false ? 'eyeOff' : 'eye'} label={reference?.visible === false ? '显示底稿' : '隐藏底稿'}
                showLabel pressed={reference?.visible === false} disabled={!reference} onClick={()=>reference && updateReference({visible:!reference.visible})}/>
              <Tool icon="trash" label="删除底稿" showLabel disabled={!reference} onClick={()=>edit(current=>current.reference ? {...current,reference:undefined} : current)}/>
            </div>
            {reference && <>
              <Slider label="底稿缩放" min={.05} max={5} step={.01} value={reference.scale} format={percentage} disabled={reference.locked}
                onChange={scale=>updateReference({scale},true)} onCommit={commitPreview}/>
              <Slider label="底稿透明度" min={0} max={1} step={.01} value={reference.opacity} format={percentage}
                onChange={opacity=>updateReference({opacity},true)} onCommit={commitPreview}/>
              <Slider label="底稿旋转" min={-180} max={180} value={reference.angle} format={degrees} disabled={reference.locked}
                onChange={angle=>updateReference({angle},true)} onCommit={commitPreview}/>
              <Tool icon="reset" label="居中并重置" showLabel disabled={reference.locked}
                onClick={()=>updateReference({x:project.artboard.width/2,y:project.artboard.height/2,angle:0,scale:.65})}/>
              <p className="quiet">{reference.locked ? '底稿已锁定，可继续创作；解锁后可拖动、缩放和旋转。' : reference.visible ? '在画板上拖动底稿，关闭面板后继续编辑作品。' : '底稿已隐藏，显示后恢复原有位置与效果。'}</p>
            </>}
            {!xhs && <><h3>可编辑图形</h3>
            <Tool icon="shapes" label="导入 SVG 图形" showLabel onClick={()=>vectorInput.current?.click()}/>
            <p className="quiet">选择单个闭合图形可更换布料、启用针迹。开放描边作为线条导入。SVG 上限 500 KB。</p></>}
          </section>}
          {!xhs && panel === 'paper' && <PaperPanel project={project} onError={showError} onSize={()=>setPanel('backing')}/>}
          {panel === 'lettering' && <LetteringPanel value={lettering} onChange={setLettering} onAdd={()=>void addLettering()} busy={letteringBusy}/>}
          {panel === 'designer' && designerMode && <DesignerPanel project={project} selected={selectedIds} tiles={tiles}
            onAdd={template => void addPattern(template)} onSvg={() => patternSvgInput.current?.click()} onError={showError} onNotice={notify} />}
          {panel === 'desk' && <div className="desk-colors">
            <div className="desk-swatches" aria-label="桌面预设颜色">
              {deskColors.map(([name, color]) => <button key={color} type="button"
                aria-pressed={deskColor.toLowerCase() === color} onClick={() => editArtboard({ deskColor: color })}>
                <i style={{ backgroundColor: color }} aria-hidden="true" />{name}
              </button>)}
            </div>
            <DeskColorInput color={deskColor} onPreview={(value) => editArtboard({ deskColor: value }, true)} onCommit={commitPreview} />
          </div>}
          {panel === 'assets' && <InspirationPanel textiles={project.textiles}
            onAddMotif={addMotif} onAddLetters={addLetters} onImport={() => svgInput.current?.click()}
            onPattern={addResourcePattern} onImportPattern={() => patternSvgInput.current?.click()}
            onImportTemplate={() => templateInput.current?.click()} />}
          {panel === 'backing' && <div className="cloth-settings">
            <h3>作品尺寸</h3>
            <ArtworkSizeFields board={project.artboard} onSettings={editArtboard} onApply={applyArtworkSize}/>
            <details className="legacy-size"><summary>等比标定（原有方式）</summary>
              <p className="quiet">按当前外观等比标定，画板及所有元素的实际尺寸会一同改变。</p>
              <ActualSizeFields width={actualBoard.width} height={actualBoard.height} label="等比标定" onApply={width=>{
                const scale = mmPerUnit(project.artboard) * width / actualBoard.width
                if (scale < .000001 || scale > 1000) { notify('该标定尺寸超出工程支持的换算范围。',true); return false }
                editArtboard({mmPerUnit:scale})
              }}/>
            </details>
            <h3>布片形状</h3>
            <div className="cloth-shapes" aria-label="布片形状">
              {(Object.keys(CLOTH_SHAPES) as ClothShape[]).map((shape) =>
                <button key={shape} type="button" aria-pressed={(project.artboard.shape ?? 'flat') === shape}
                  onClick={() => setClothShape(shape)}>
                  <svg viewBox="0 0 100 100" aria-hidden="true"><path d={CLOTH_SHAPES[shape].d} /></svg>
                  <span>{CLOTH_SHAPES[shape].label}</span>
                </button>)}
            </div>
            {project.artboard.shape && project.artboard.shape !== 'flat' && <div className="cloth-edges" aria-label="布边样式">
              <button type="button" aria-pressed={project.artboard.edge !== 'clean'} onClick={() => setClothEdge('frayed')}>自然毛边</button>
              <button type="button" aria-pressed={project.artboard.edge === 'clean'} onClick={() => setClothEdge('clean')}>整齐裁边</button>
            </div>}
            <h3>画布比例</h3>
            <div className="board-ratios" aria-label="画布比例">
              {boardRatios.map(([label, width, height]) =>
                <button key={label} type="button" aria-pressed={project.artboard.width * height === project.artboard.height * width}
                  onClick={() => setRatio(width, height)}>{label}</button>)}
            </div>
            <h3>底布材质</h3>
            <FabricPicker target="底布" textiles={project.textiles} selected={project.artboard.textileId}
              fill={project.artboard.fill} color={project.artboard.background}
              onFill={(fill) => editArtboard({ fill })} onColor={(background) => editArtboard({ background })}
              onSelect={(textileId) => editArtboard({ textileId, fill: undefined })} onImport={free ? undefined : (file) => void addTextile(file)} />
            {(project.artboard.fill === 'burlap' || (!project.artboard.fill && project.artboard.textileId)) && <Slider label="底布纹理大小"
              value={project.artboard.textureScale ?? 1} {...LIMITS.textureScale} step={0.05} format={percentage}
              onChange={(textureScale) => editArtboard({ textureScale }, true)} onCommit={commitPreview} />}
            <h3>底布收边</h3>
            <div className="edge-finishes" aria-label="底布收边方式">
              <button type="button" aria-pressed={!project.artboard.finish} onClick={() => setFinish(undefined)}>无收边</button>
              {stitches.includes('blanket') && <button type="button" aria-pressed={project.artboard.finish?.mode === 'blanket'} onClick={() => setFinish('blanket')}>锁边</button>}
              {stitches.includes('overcast') && <button type="button" aria-pressed={project.artboard.finish?.mode === 'wrap'} onClick={() => setFinish('wrap')}>斜线包边</button>}
              <button type="button" aria-pressed={project.artboard.finish?.mode === 'sewn'} onClick={() => setFinish('sewn')}>针线缝纫</button>
            </div>
            {project.artboard.finish && <div className="edge-controls">
              {project.artboard.finish.mode === 'sewn' && <StitchPicker kinds={stitches}
                active={project.artboard.finish.stitch.kind}
                onChange={kind => editFinish({ kind, ...STITCH_DEFAULTS[kind] })} />}
              <Slider label="收边距边缘" value={project.artboard.finish.stitch.inset}
                {...LIMITS.stitchInset} format={units} onChange={inset => editFinish({ inset }, true)} onCommit={commitPreview} />
              <ThreadControls thread={project.artboard.finish.stitch} onChange={editFinish} onCommit={commitPreview} palette />
            </div>}
          </div>}
          {panel === 'layers' && <>
            <div className="layer-actions"><span>{project.layers.length} 个图层</span>
              <Tool icon="frame" label="全选" disabled={!project.layers.length} onClick={selectAll} showLabel />
              <Tool icon="up" label="上移一层" disabled={activeIndex < 0 || selectionEnd === project.layers.length - 1} onClick={() => reorder(1)} />
              <Tool icon="down" label="下移一层" disabled={activeIndex < 1} onClick={() => reorder(-1)} />
            </div>
          <div className="layer-list" aria-label="图层列表">
            {project.layers.slice().reverse().map((layer) => {
              const line = isStitchedLine(layer)
              const textile = line ? undefined : project.textiles.find(({ id }) => id === layer.fabric.textileId)
              const chipStyle = line ? { color: layer.stitch.color } : layer.fabric.fill
                ? { backgroundColor: layer.fabric.color ?? '#aa926e' } : textile ? { backgroundImage: `url(${textile.tile})` } : undefined
              return <button type="button" key={layer.id} className="layer" aria-pressed={selectedIds.includes(layer.id)} onClick={() => selectForEditing([layer.id], true)}>
                <span className={`layer-chip${line ? ' line-chip' : ''}`} style={chipStyle}>{line && <Icon name="needle" size={14} />}</span>
                <span>{layer.name}</span>
              </button>
            })}
            {!project.layers.length && <p className="quiet">画出的布片和缝线会显示在这里。</p>}
          </div>
          </>}
          {panel === 'settings' && <>
            {vectors && <section className="properties">
              <h3>{selected.length > 1 ? '所选图形' : '导入图案'}</h3>
              <Slider label="图案缩放" value={vectorScale} step={.01} format={percentage}
                min={Math.max(...selected.map(layer=>LIMITS.scale.min*vectorScale/layer.transform.scale))}
                max={Math.min(...selected.map(layer=>LIMITS.scale.max*vectorScale/layer.transform.scale))}
                onChange={resizeVectors} onCommit={commitPreview}/>
              <Slider label="图案透明度" min={0} max={1} step={.01} format={percentage}
                value={selected[0].opacity ?? 1} onCommit={commitPreview}
                onChange={opacity=>edit(current=>({...current,layers:current.layers.map(layer=>
                  selectedIds.includes(layer.id) ? {...layer,opacity} : layer)}),true)}/>
            </section>}
            {mode !== 'select' && <>
              <ShapePicker value={shapes[mode]} line={mode === 'line'} onChange={shape=>setShapes(current=>({...current,[mode]:shape}))} />
              {shapes[mode] === 'roundedRect' && <section className="properties">
                <Slider label="圆角大小" value={rounding[mode]} min={0} max={50} format={value=>value+'%'}
                  onChange={value=>setRounding(current=>({...current,[mode]:value}))} onCommit={()=>{}} />
              </section>}
              {shapes[mode] === 'freehand' ? <section className="properties">
              <Slider label="平滑度" value={smoothing[mode]} min={0} max={100} format={value => `${value}%`}
                onChange={value => setSmoothing(current => ({ ...current, [mode]: value }))} onCommit={() => {}} />
              <p className="quiet">仅用于后续绘制，保留主要轮廓与转折。</p>
            </section> : <p className="quiet">拖动绘制，Shift 锁定比例，Esc 取消。</p>}</>}
            {activeOutline && activePatch && mode === 'select' && <section className="properties"><h3>布片实际尺寸（mm）</h3>
              <ActualSizeFields width={activeOutline.width} height={activeOutline.height} label="布片实际" onApply={width=>{
                const scale=activePatch.transform.scale*width/activeOutline.width
                if(scale<LIMITS.scale.min||scale>LIMITS.scale.max){notify('该尺寸超出当前布片可缩放范围。',true);return false}
                transformLayer(activePatch.id,{...activePatch.transform,scale})
              }}/><p className="quiet">当前轮廓外接尺寸，包含旋转及镜像。</p>
            </section>}
            {active && mode === 'select' && <p className="subject">{active.name}</p>}
            {mode === 'select' && !letteringSelection && <PresentationControls layers={selected} onMode={changePresentation} onEmbroidery={embroideryEdit}
              onPath={(id, enabled) => embroideryEdit({ paths: active?.embroidery?.paths?.map(path => path.id === id ? { ...path, enabled } : path) })} />}
            {active?.vectorStroke && !active.presentation && <section className="properties">
              <label className="color-row"><span>描边颜色</span>
                <input type="color" aria-label="描边颜色" value={active.vectorStroke.color}
                  onInput={event => vectorStrokeEdit({ color: event.currentTarget.value }, true)}
                  onChange={commitPreview} onBlur={commitPreview} />
              </label>
              <Slider label="描边粗细" value={active.vectorStroke.width} min={.001} max={Math.max(64, active.vectorStroke.width)}
                step={.1} format={units} onChange={width => vectorStrokeEdit({ width }, true)} onCommit={commitPreview} />
            </section>}
        {lineSettings ? <section className="properties thread line-properties">
          {activeLine?.vectorStroke && <label><input type="checkbox" checked={lineSettings.enabled !== false}
            onChange={event => lineEdit({ enabled: event.currentTarget.checked })} />启用针迹</label>}
          {letteringSelection ? <p className="quiet">单线手作绣字 · 平针 · 间距 0 px</p> : <><div className="property-heading"><h3>针法</h3></div>
          <StitchPicker kinds={stitches} active={lineSettings.kind} onChange={(kind) => {
            if (kind !== lineSettings.kind) lineEdit({ kind, ...STITCH_DEFAULTS[kind] })
          }} /></>}
          <ThreadControls thread={lineSettings} onChange={lineEdit} onCommit={commitPreview} palette fixedStitch={letteringSelection} />
          {mode === 'select' && activePatch?.presentation === 'thread' && <Slider label="轮廓留边" value={(lineSettings as StitchSettings).inset}
            {...LIMITS.stitchInset} format={units} onChange={inset => stitchEdit({ inset }, true)} onCommit={commitPreview} />}
        </section> : patchOptions ? <>
          <section className="material properties">
            <div className="property-heading"><h3>布料</h3>
              <span>{patchOptions.fabric.fill === 'solid' ? '纯色' : patchOptions.fabric.fill === 'burlap' ? '素色粗麻' : materialName}</span>
            </div>
            <FabricPicker target="拼布" textiles={project.textiles} selected={patchOptions.fabric.textileId}
              fill={patchOptions.fabric.fill} color={patchOptions.fabric.color ?? '#aa926e'}
              onFill={(fill) => fabricEdit({ fill })} onColor={(color) => fabricEdit({ color })}
              check={patchOptions.fabric.check} onCheck={check=>fabricEdit({ check },true)} onCommit={commitPreview}
              onSelect={(textileId) => fabricEdit({ textileId, fill: undefined, check: undefined })} onImport={free ? undefined : (file) => void addTextile(file, mode === 'select' && activePatch ? { patchId: activePatch.id } : 'brush')} />
            {patchOptions.fabric.fill !== 'solid' && <>
              <Slider label="纹理大小" value={patchOptions.fabric.scale} {...LIMITS.textureScale} step={0.05} format={percentage}
                onChange={(scale) => fabricEdit({ scale }, true)} onCommit={commitPreview} />
              <Slider label="纹理角度" value={patchOptions.fabric.angle} min={-180} max={180} format={degrees}
                onChange={(angle) => fabricEdit({ angle }, true)} onCommit={commitPreview} />
            </>}
          </section>

          {(mode !== 'select' || activePatch?.presentation !== 'patchwork') && <section className="properties thread">
            {activePatch?.vectorFill && <label><input type="checkbox" checked={patchOptions.stitch.enabled !== false}
              onChange={event => stitchEdit({ enabled: event.currentTarget.checked })} />启用针迹</label>}
            <div className="property-heading"><h3>针迹</h3></div>
            <StitchPicker kinds={stitches} active={patchOptions.stitch.kind} onChange={(kind) => {
              if (kind !== patchOptions.stitch.kind) stitchEdit({ kind, ...STITCH_DEFAULTS[kind] })
            }} />
            <div className="seam-control">
              <Slider label="布边留量" value={patchOptions.stitch.inset} {...LIMITS.stitchInset} format={units}
                onChange={(inset) => stitchEdit({ inset }, true)} onCommit={commitPreview} />
              <p>针脚与裁切边之间露出的布料</p>
            </div>
            <ThreadControls thread={patchOptions.stitch} onChange={stitchEdit} onCommit={commitPreview} />
          </section>}
        </> : !selected.length && <div className="empty-inspector"><Icon name="cursor" size={26} /><p>选中布片或缝线后，可以调整属性。</p></div>}
          </>}
        </div>
      </aside>}
    </main>
    {notice && <div role={notice.error ? 'alert' : 'status'} className={`notice ${notice.error ? 'error' : ''}`}>
      <span>{notice.message}</span><Tool icon="close" label="关闭提示" onClick={() => setNotice(null)} />
    </div>}
  </div>
}
