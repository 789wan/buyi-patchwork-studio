import { isPatch, LIMITS, newId, type Layer, type Project } from '../editor/model'
import { layerBounds, usedGroups } from '../editor/groups'
import { loadProjectTiles, readModel, saveBlob } from './project'
import { drawArtboard, layerRenderer, type Tiles } from '../render/draw'
import { textileDependencies } from '../editor/presentation'

export interface PatternTemplate {
  format: 'patchwork-template'
  templateVersion: 2
  id: string
  name: string
  categoryId: string
  preview: string
  bounds: { x: number; y: number; width: number; height: number }
  dependencies: { textileIds: string[] }
  project: Project
}

function portableReference(value: unknown): value is string {
  return typeof value === 'string' && value.length < 1_000_000 &&
    (value === '' || /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value) || /^\.\/[\w./-]+$/.test(value) && !value.includes('..'))
}

export function createTemplate(project: Project, ids: string[], name: string, categoryId = 'decorations'): PatternTemplate {
  const layers = project.layers.filter(layer => ids.includes(layer.id))
  const motifIds = new Set(layers.filter(isPatch).map(layer => layer.motifId))
  const textileIds = textileDependencies(layers)
  const design: Project = {
    ...project, reference: undefined, artboard: { ...project.artboard, textileId: undefined, finish: undefined },
    layers, groups: usedGroups(project.groups, layers),
    motifs: project.motifs.filter(motif => motifIds.has(motif.id)),
    textiles: project.textiles.filter(textile => textileIds.has(textile.id)),
  }
  return {
    format: 'patchwork-template', templateVersion: 2, id: newId(), name, categoryId, preview: '',
    bounds: layerBounds(project, layers), dependencies: { textileIds: [...textileIds] }, project: design,
  }
}

export function parseTemplate(text: string): PatternTemplate {
  if (new Blob([text]).size > LIMITS.projectBytes) throw new Error('图案模板文件太大。')
  let value: PatternTemplate
  try { value = JSON.parse(text) } catch { throw new Error('图案模板不是有效的 JSON。') }
  if (!value || value.format !== 'patchwork-template' || ![1, 2].includes(value.templateVersion)) throw new Error('图案模板格式或版本不受支持。')
  for (const word of [value.id, value.name, value.categoryId]) {
    if (typeof word !== 'string' || !word.trim() || word.length > 90) throw new Error('图案模板名称或编号无效。')
  }
  if (!portableReference(value.preview)) throw new Error('图案缩略图必须使用可迁移的相对引用或内嵌 PNG。')
  const project = readModel(value.project)
  if (!project.layers.length) throw new Error('图案模板没有可编辑图层。')
  const bounds = value.bounds
  if (!bounds || ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) || bounds.width <= 0 || bounds.height <= 0 ||
      Math.max(Math.abs(bounds.x), Math.abs(bounds.y), bounds.width, bounds.height) > 65536) throw new Error('图案模板边界无效。')
  const actual = layerBounds(project)
  if (bounds.x > actual.x + .01 || bounds.y > actual.y + .01 ||
      bounds.x + bounds.width < actual.x + actual.width - .01 || bounds.y + bounds.height < actual.y + actual.height - .01) throw new Error('图案模板边界未包含全部图层。')
  const dependencies = value.dependencies
  if (!dependencies || !Array.isArray(dependencies.textileIds) ||
      dependencies.textileIds.some(id => typeof id !== 'string' || !project.textiles.some(textile => textile.id === id)) ||
      [...textileDependencies(project.layers)].some(id => !dependencies.textileIds.includes(id))) throw new Error('图案模板资源依赖不完整。')
  return { ...value, templateVersion: 2, project }
}

export function serializeTemplate(template: PatternTemplate) {
  const text = JSON.stringify(template, null, 2)
  parseTemplate(text)
  return text
}

export function saveTemplate(template: PatternTemplate) {
  saveBlob(new Blob([serializeTemplate(template)], { type: 'application/json' }), '布间图案.template.json')
}

export function templatePreview(template: PatternTemplate, tiles: Tiles, backing?: Project) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 240
  const context = canvas.getContext('2d')!
  if (backing) drawArtboard(context, { ...backing.artboard, width: 240, height: 240, shape: 'flat', finish: undefined }, backing.textiles, tiles)
  const bounds = template.bounds
  const scale = 216 / Math.max(bounds.width, bounds.height)
  context.translate(120 - (bounds.x + bounds.width / 2) * scale, 120 - (bounds.y + bounds.height / 2) * scale)
  context.scale(scale, scale)
  const renderer = layerRenderer(template.project, tiles)
  for (const layer of template.project.layers) {
    const t = layer.transform
    context.save()
    context.translate(t.x, t.y)
    context.rotate(t.angle * Math.PI / 180)
    context.scale(t.scale * (t.flipX ? -1 : 1), t.scale * (t.flipY ? -1 : 1))
    renderer(layer).draw(context)
    context.restore()
  }
  return canvas.toDataURL('image/png')
}

export async function instantiateTemplate(template: PatternTemplate, target: Project) {
  const source = template.project
  const layerIds = new Map(source.layers.map(item => [item.id, newId()]))
  const motifIds = new Map(source.motifs.map(item => [item.id, newId()]))
  const textileIds = new Map(source.textiles.map(item => [item.id,
    target.textiles.find(existing => existing.tile === item.tile && existing.name === item.name &&
      existing.representativeColor === item.representativeColor)?.id ?? newId()]))
  const groupIds = new Map((source.groups ?? []).map(item => [item.id, newId()]))
  const outerId = newId()
  const bounds = template.bounds
  const scale = Math.min(1, target.artboard.width * .72 / bounds.width, target.artboard.height * .72 / bounds.height)
  const layers: Layer[] = structuredClone(source.layers).map(layer => {
    const placement = {
      ...layer, id: layerIds.get(layer.id)!, groupId: layer.groupId ? groupIds.get(layer.groupId)! : outerId,
      modeSettings: layer.modeSettings ? Object.fromEntries(Object.entries(layer.modeSettings).map(([mode, settings]) => [
        mode, { ...settings, fabric: settings.fabric ? { ...settings.fabric, textileId: textileIds.get(settings.fabric.textileId)! } : undefined },
      ])) : undefined,
      transform: { ...layer.transform,
        x: target.artboard.width / 2 + (layer.transform.x - bounds.x - bounds.width / 2) * scale,
        y: target.artboard.height / 2 + (layer.transform.y - bounds.y - bounds.height / 2) * scale,
        scale: layer.transform.scale * scale },
    }
    if (placement.transform.scale < LIMITS.scale.min) throw new Error('图案细节过小，无法适配当前画板。')
    return isPatch(placement) ? { ...placement, motifId: motifIds.get(placement.motifId)!,
      fabric: { ...placement.fabric, textileId: textileIds.get(placement.fabric.textileId)! } } : placement
  })
  const motifs = source.motifs.map(motif => ({ ...motif, id: motifIds.get(motif.id)! }))
  const textiles = source.textiles.filter(textile => !target.textiles.some(existing => existing.id === textileIds.get(textile.id)))
    .map(textile => ({ ...textile, id: textileIds.get(textile.id)!, imported: true as const }))
  const groups = [{ id: outerId, name: template.name }, ...(source.groups ?? []).map(group => ({
    ...group, id: groupIds.get(group.id)!, parentId: group.parentId ? groupIds.get(group.parentId)! : outerId,
  }))]
  const project = { ...target, layers: [...target.layers, ...layers], motifs: [...target.motifs, ...motifs],
    textiles: [...target.textiles, ...textiles], groups: [...(target.groups ?? []), ...groups] }
  readModel(project)
  const tiles = await loadProjectTiles(project)
  return { project, layers, tiles }
}
