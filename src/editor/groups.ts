import { isStitchedLine, type Layer, type LayerGroup, type Project } from './model'
import { prepareLine, prepareMotif } from '../geometry/paths'
import { embroideryGeometry } from '../geometry/embroidery'

export function rootGroup(project: Project, layer: Layer) {
  let group = project.groups?.find(item => item.id === layer.groupId)
  while (group?.parentId) group = project.groups?.find(item => item.id === group!.parentId)
  return group
}

export function expandSelection(project: Project, ids: string[]) {
  const groups = new Set(project.layers.filter(layer => ids.includes(layer.id)).map(layer => rootGroup(project, layer)?.id).filter(Boolean))
  return project.layers.filter(layer => ids.includes(layer.id) || groups.has(rootGroup(project, layer)?.id)).map(layer => layer.id)
}

export function usedGroups(groups: LayerGroup[] = [], layers: Layer[]) {
  const used = new Set(layers.map(layer => layer.groupId))
  for (const layer of layers) {
    let group = groups.find(item => item.id === layer.groupId)
    while (group?.parentId) {
      used.add(group.parentId)
      group = groups.find(item => item.id === group!.parentId)
    }
  }
  return groups.filter(group => used.has(group.id))
}

export function layerBounds(project: Project, layers = project.layers) {
  if (!layers.length) throw new Error('请先选择需要保存的图案。')
  const points = layers.flatMap(layer => {
    const shape = isStitchedLine(layer) ? prepareLine(layer.geometry)
      : prepareMotif(project.motifs.find(motif => motif.id === layer.motifId)!)
    const padding = Math.max((layer.vectorStroke?.width ?? 0) * (layer.vectorStroke?.miterLimit ?? 1),
      layer.stitch.enabled === false ? 0 : layer.stitch.width * 4 + layer.stitch.length,
      ...Object.values(layer.modeSettings ?? {}).map(settings => settings!.stitch.width * 4 + settings!.stitch.length + 8))
    const paths = layer.embroidery?.paths?.map(embroideryGeometry) ?? []
    const width = Math.max(shape.width / 2, ...paths.map(path => Math.abs(path.x) + path.width / 2)) * 2 + padding * 2
    const height = Math.max(shape.height / 2, ...paths.map(path => Math.abs(path.y) + path.height / 2)) * 2 + padding * 2
    const t = layer.transform
    const matrix = new DOMMatrix().translate(t.x, t.y).rotate(t.angle).scale(t.scale * (t.flipX ? -1 : 1), t.scale * (t.flipY ? -1 : 1))
    return [[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y]) => matrix.transformPoint({ x: x * width / 2, y: y * height / 2 }))
  })
  const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y))
  return { x, y, width: Math.max(...points.map(p => p.x)) - x, height: Math.max(...points.map(p => p.y)) - y }
}
