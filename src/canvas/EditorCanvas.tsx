import { ActiveSelection, Canvas, FabricObject, Group, util } from 'fabric/es'
import { useLayoutEffect, useRef } from 'react'
import { LIMITS, type Artboard, type Layer, type LineStitchSettings, type Project, type Transform } from '../editor/model'
import { clothOutline } from '../geometry/cloth'
import type { DrawPoint } from '../geometry/drawing'
import { DrawingOverlay } from './DrawingOverlay'
import { pixelRatio, watchPixelRatio } from './display'
import type { DrawingShape, ShapeOutline } from '../geometry/shapes'
import { drawReference } from '../io/reference'
import { drawArtboard, layerRenderer, type Tiles } from '../render/draw'

class ClothCanvas extends Canvas {
  cloth?: Path2D

  override getRetinaScaling() {
    return this.enableRetinaScaling ? pixelRatio() : 1
  }

  override _renderObjects(context: CanvasRenderingContext2D, objects: FabricObject[]) {
    if (!this.cloth) {
      super._renderObjects(context, objects)
      return
    }
    context.save()
    try {
      context.clip(this.cloth)
      super._renderObjects(context, objects)
    } finally {
      context.restore()
    }
  }
}

type RenderLayer = ReturnType<ReturnType<typeof layerRenderer>>

class LayerView extends FabricObject {
  layer: Layer
  painter: RenderLayer

  constructor(layer: Layer, painter: RenderLayer) {
    super({
      originX: 'center', originY: 'center', objectCaching: false, strokeWidth: 0,
      lockScalingFlip: true, minScaleLimit: LIMITS.scale.min, lockSkewingX: true, lockSkewingY: true,
      transparentCorners: false, cornerSize: 9, touchCornerSize: 16,
      cornerColor: '#fffaf0', cornerStyle: 'circle', cornerStrokeColor: '#80679c', borderColor: '#80679c',
      borderDashArray: [4, 3], padding: 5,
    })
    this.layer = layer
    this.painter = painter
    this.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false })
    this.apply(layer, painter)
  }

  apply(layer: Layer, painter: RenderLayer) {
    this.layer = layer
    this.painter = painter
    const { width, height } = painter
    const { x, y, scale, angle, flipX, flipY } = layer.transform
    this.set({ width, height, left: x, top: y, angle, scaleX: scale, scaleY: scale, flipX, flipY })
    this.setCoords()
  }

  override _render(context: CanvasRenderingContext2D) {
    this.painter.draw(context)
  }
}

function members(object: FabricObject): LayerView[] {
  return object instanceof LayerView ? [object] : object instanceof Group ? object.getObjects().flatMap(members) : []
}

function releaseGroups(object: FabricObject) {
  if (!(object instanceof Group)) return
  for (const child of object.removeAll()) releaseGroups(child)
}

interface Props {
  project: Project
  tiles: Tiles
  selected: string[]
  mode: 'select' | 'patch' | 'line'
  brush: LineStitchSettings
  shape: DrawingShape
  rounding: number
  moveReference?: (x:number,y:number)=>void
  onDraw: (points: DrawPoint[], outline?: ShapeOutline) => void
  onSelect: (ids: string[]) => void
  onSelectAll: () => void
  onTransform: (updates: { id: string; transform: Transform }[]) => void
  onScale: (factor: number) => void
}

interface Scene {
  canvas: ClothCanvas
  views: Map<string, LayerView>
  artboard: Artboard
  project: Project
  tiles: Tiles
  resize: () => void
  density: number
}

export function EditorCanvas(props: Props) {
  const drag = useRef<{id:number; x:number; y:number; left:number; top:number} | null>(null)
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!props.moveReference) drag.current = null
  }, [props.moveReference])
  const element = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Scene | null>(null)
  const latest = useRef(props)

  useLayoutEffect(() => { latest.current = props }, [props])

  useLayoutEffect(() => {
    if (!host.current || !element.current) return
    const container = host.current
    const canvas = new ClothCanvas(element.current, {
      selectionKey: [], uniformScaling: true, uniScaleKey: null,
      selectionColor: 'rgba(128, 103, 156, .15)', selectionBorderColor: '#80679c', selectionDashArray: [4, 3],
      preserveObjectStacking: true, renderOnAddRemove: false, skipOffscreen: false,
      moveCursor: 'grab', hoverCursor: 'grab', perPixelTargetFind: true, targetFindTolerance: 4,
    })
    const current: Scene = {
      canvas, density: 0, views: new Map(), artboard: latest.current.project.artboard,
      project: latest.current.project, tiles: latest.current.tiles,
      resize: () => {
        const { width, height } = current.artboard
        const factor = Math.min(Math.max(1, container.clientWidth) / width, Math.max(1, container.clientHeight) / height, 1.2)
        const dimensions = { width: width * factor, height: height * factor }
        const density=canvas.getRetinaScaling()
        if (canvas.getWidth() !== dimensions.width || canvas.getHeight() !== dimensions.height || current.density !== density) {
          canvas.setDimensions(dimensions)
          current.density=density
        }
        canvas.setViewportTransform([factor, 0, 0, factor, 0, 0])
        container.style.setProperty('--board-width', `${dimensions.width}px`)
        container.style.setProperty('--board-height', `${dimensions.height}px`)
        latest.current.onScale(factor)
        canvas.requestRenderAll()
      },
    }
    canvas.cloth = clothOutline(current.artboard)?.path
    scene.current = current

    canvas.on('contextmenu', ({ e }) => {
      if (latest.current.mode !== 'select') return
      e.preventDefault()
      latest.current.onSelectAll()
    })
    canvas.on('mouse:up', ({ e, isClick, target, transform }) => {
      if (latest.current.mode !== 'select' || ('button' in e && e.button !== 0)) return
      // A click can pick one layer inside the selection. A drag belongs to the entire selection.
      if (isClick && target instanceof ActiveSelection && !transform?.corner) {
        const hit = canvas.findTarget(e).currentTarget
        if (hit) canvas.setActiveObject(hit)
        else canvas.discardActiveObject()
        canvas.requestRenderAll()
      }
      latest.current.onSelect(canvas.getActiveObjects().flatMap(members).map(view => view.layer.id))
    })
    canvas.on('object:scaling', ({ target }) => {
      const scales = members(target).map(member => member.layer.transform.scale)
      const min = target instanceof Group ? LIMITS.scale.min / Math.min(...scales) : LIMITS.scale.min
      const max = target instanceof Group ? LIMITS.scale.max / Math.max(...scales) : LIMITS.scale.max
      const scale = Math.max(min, Math.min(max, target.scaleX))
      target.set({ scaleX: scale, scaleY: scale })
    })
    canvas.on('object:modified', ({ target }) => {
      const updates = members(target).map(view => {
        const t = util.qrDecompose(view.calcTransformMatrix())
        return { id: view.layer.id, transform: {
          x: t.translateX, y: t.translateY, scale: Math.abs(t.scaleX), angle: t.angle % 360,
          flipX: false, flipY: t.scaleY < 0,
        } }
      })
      if (updates.length) latest.current.onTransform(updates)
    })
    canvas.on('before:render', ({ ctx }) => {
      ctx.save()
      ctx.transform(...canvas.viewportTransform)
      drawArtboard(ctx, current.artboard, current.project.textiles, current.tiles, !!canvas.cloth)
      if (canvas.cloth) ctx.clip(canvas.cloth)
      drawReference(ctx,current.project.reference)
      ctx.restore()
    })

    const observer = new ResizeObserver(current.resize)
    observer.observe(container)
    const stopDensity=watchPixelRatio(current.resize)
    current.resize()
    return () => {
      observer.disconnect()
      stopDensity()
      void canvas.dispose()
      scene.current = null
    }
  }, [])

  useLayoutEffect(() => {
    const current = scene.current
    if (!current) return
    const { canvas, views } = current
    if (current.project.reference !== props.project.reference &&
        current.project.layers === props.project.layers && current.project.artboard === props.project.artboard &&
        current.tiles === props.tiles &&
        !props.selected.length && !canvas.getActiveObject() && canvas.selection === (props.mode === 'select')) {
      current.project = props.project
      canvas.requestRenderAll()
      return
    }
    canvas.selection = props.mode === 'select'
    canvas.skipTargetFind = !canvas.selection
    canvas.discardActiveObject()
    for (const object of canvas.getObjects()) releaseGroups(object)
    canvas.remove(...canvas.getObjects())
    if (current.artboard !== props.project.artboard) {
      current.artboard = props.project.artboard
      canvas.cloth = clothOutline(current.artboard)?.path
      current.resize()
    }
    const order = new Set(props.project.layers.map(({ id }) => id))
    for (const [id, object] of views) {
      if (!order.has(id)) {
        canvas.remove(object)
        views.delete(id)
      }
    }
    const materialsChanged = current.project.motifs !== props.project.motifs ||
      current.project.textiles !== props.project.textiles || current.tiles !== props.tiles ||
      current.project.layers !== props.project.layers
    current.project = props.project
    current.tiles = props.tiles
    const renderer = layerRenderer(props.project, props.tiles)
    props.project.layers.forEach((layer, index) => {
      let view = views.get(layer.id)
      if (!view) {
        view = new LayerView(layer, renderer(layer))
        views.set(layer.id, view)
        canvas.add(view)
      } else if (view.layer !== layer || materialsChanged) {
        view.apply(layer, renderer(layer))
      }
      canvas.moveObjectTo(view, index)
    })
    // Groups store membership only. World transforms stay in the project and are applied before rebuilding.
    const groups = props.project.groups ?? []
    const roots: FabricObject[] = []
    const build = (parentId?: string): FabricObject[] => {
      const objects: FabricObject[] = []
      for (const layer of props.project.layers) {
        if (layer.groupId === parentId) objects.push(views.get(layer.id)!)
      }
      for (const group of groups.filter(group => group.parentId === parentId)) {
        const children = build(group.id)
        const view = new Group(children, {
          objectCaching: false, subTargetCheck: false, interactive: false,
          lockScalingFlip: true, lockSkewingX: true, lockSkewingY: true,
          cornerColor: '#fffaf0', cornerStrokeColor: '#80679c', borderColor: '#80679c',
          cornerStyle: 'circle', transparentCorners: false, cornerSize: 9, borderDashArray: [4, 3],
        })
        view.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false })
        objects.push(view)
      }
      return objects.sort((a, b) => props.project.layers.indexOf(members(a)[0].layer) - props.project.layers.indexOf(members(b)[0].layer))
    }
    roots.push(...build())
    canvas.remove(...canvas.getObjects())
    canvas.add(...roots)
    const chosen = props.mode === 'select' ? roots.filter(object => members(object).some(view => props.selected.includes(view.layer.id))) : []
    if (chosen.length === 1) canvas.setActiveObject(chosen[0])
    if (chosen.length > 1) {
      const group = new ActiveSelection(chosen, {
        canvas, lockScalingFlip: true, lockSkewingX: true, lockSkewingY: true,
        transparentCorners: false, cornerStyle: 'circle', cornerSize: 9, touchCornerSize: 16,
        cornerColor: '#fffaf0', cornerStrokeColor: '#80679c', borderColor: '#80679c',
        borderDashArray: [4, 3], padding: 5,
      })
      group.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false })
      canvas.setActiveObject(group)
    }
    canvas.requestRenderAll()
  }, [props.project, props.selected, props.tiles, props.mode])

  return <div className="canvas-slot" data-shaped={!!clothOutline(props.project.artboard)} ref={host}>
    <canvas ref={element} aria-label="布艺编辑画板" />
    {props.moveReference && <div className="drawing-overlay" style={{cursor:'move'}} aria-label="拖动参考底稿"
      onPointerDown={event=>{
        const ref = props.project.reference
        if (!ref || ref.locked || !ref.visible || drag.current || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = {id:event.pointerId,x:ref.x,y:ref.y,left:event.clientX,top:event.clientY}
      }}
      onLostPointerCapture={()=>{drag.current=null}}
      onPointerMove={event=>{
        const start = drag.current
        if (!start || event.pointerId !== start.id) return
        const bounds = event.currentTarget.getBoundingClientRect()
        const {width,height} = props.project.artboard
        props.moveReference?.(Math.max(0,Math.min(width,start.x+(event.clientX-start.left)*width/bounds.width)),
          Math.max(0,Math.min(height,start.y+(event.clientY-start.top)*height/bounds.height)))
      }} />}
    {props.mode !== 'select' && <DrawingOverlay key={props.mode + ':' + props.shape} artboard={props.project.artboard} shape={props.shape} rounding={props.rounding}
      thread={props.mode === 'line' ? props.brush : undefined} onDraw={props.onDraw} />}
  </div>
}
