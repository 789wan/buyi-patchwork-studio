import { isPatch, LIMITS, type Layer } from '../editor/model'
import { presentationFabric } from '../editor/presentation'
import { parseTemplate, type PatternTemplate } from './template'
import { saveBlob } from './project'
import { readSvg } from './svg'
import { defaultArtboard } from '../editor/model'

export interface DesignerResource {
  format: 'buyi-resource'
  version: 1
  id: string
  type: 'element' | 'pattern'
  name: string
  categoryId: string
  tags: string[]
  thumbnail: string
  template: PatternTemplate
}
const storageKey = 'buyi-designer-resources-v1'

export function parseResource(text: string): DesignerResource {
  if (new Blob([text]).size > LIMITS.projectBytes + 4_000_000) throw new Error('资源包太大。')
  const raw = JSON.parse(text)
  if (!raw || raw.format !== 'buyi-resource' || raw.version !== 1) throw new Error('原创资源包格式或版本不受支持。')
  for (const value of [raw.id, raw.name, raw.categoryId]) {
    if (typeof value !== 'string' || !value.trim() || value.length > 90) throw new Error('资源名称、分类或编号无效。')
  }
  if (!['element', 'pattern'].includes(raw.type) || !Array.isArray(raw.tags) || raw.tags.length > 24 ||
      raw.tags.some((tag: unknown) => typeof tag !== 'string' || tag.length > 40)) throw new Error('资源类型或标签无效。')
  if (typeof raw.thumbnail !== 'string' || raw.thumbnail.length > 4_000_000 ||
      !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(raw.thumbnail)) throw new Error('资源缩略图须为内嵌 PNG。')
  const header = atob(raw.thumbnail.slice(22, 66))
  const bytes = Uint8Array.from(header, character => character.charCodeAt(0))
  if (header.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || header.slice(12, 16) !== 'IHDR' || bytes.length < 24) throw new Error('缩略图 PNG 无效。')
  const dimensions = new DataView(bytes.buffer)
  if ([dimensions.getUint32(16), dimensions.getUint32(20)].some(size => size < 1 || size > 2048)) throw new Error('缩略图尺寸过大。')
  const template = parseTemplate(JSON.stringify(raw.template))
  template.name = raw.name
  template.categoryId = raw.categoryId
  return { format: 'buyi-resource', version: 1, id: raw.id, type: raw.type, name: raw.name,
    categoryId: raw.categoryId, tags: raw.tags, thumbnail: raw.thumbnail, template }
}

export function loadResources() {
  const raw = localStorage.getItem(storageKey)
  if (!raw) return []
  const entries = JSON.parse(raw)
  if (!Array.isArray(entries) || entries.length > 100) throw new Error('本地资源库格式无效。')
  return entries.map(item => parseResource(JSON.stringify(item)))
}

export function storeResources(resources: DesignerResource[]) {
  if (resources.length > 100) throw new Error('本地资源库最多保存 100 项。')
  try { localStorage.setItem(storageKey, JSON.stringify(resources)) }
  catch { throw new Error('本地存储空间不足或不可用，请先导出资源包备份，再删除部分本地资源。') }
}

export function exportResource(resource: DesignerResource) {
  const validated = parseResource(JSON.stringify(resource))
  saveBlob(new Blob([JSON.stringify(validated, null, 2)], { type: 'application/json' }), '布间原创资源.buyi-resource.json')
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
export function resourceSvg(resource: DesignerResource) {
  const template = resource.template, bounds = template.bounds
  const layerSvg = (layer: Layer) => {
    const t = layer.transform
    const path = isPatch(layer) ? template.project.motifs.find(item => item.id === layer.motifId)!.path : layer.geometry.path
    const fabric = presentationFabric(layer)
    const fill = fabric ? fabric.color ?? template.project.textiles.find(item => item.id === fabric.textileId)?.representativeColor ?? '#aa926e' : 'none'
    const stroke = layer.vectorStroke
    return `<path id="${escape(layer.id)}"${layer.opacity === undefined ? '' : ' opacity="'+layer.opacity+'"'} transform="translate(${t.x} ${t.y}) rotate(${t.angle}) scale(${t.scale * (t.flipX ? -1 : 1)} ${t.scale * (t.flipY ? -1 : 1)})" d="${escape(path)}" fill="${fill}" fill-rule="${isPatch(layer) ? template.project.motifs.find(item => item.id === layer.motifId)!.fillRule : 'nonzero'}" stroke="${stroke?.color ?? (isPatch(layer) ? 'none' : layer.stitch.color)}" stroke-width="${stroke?.width ?? layer.stitch.width}"/>`
  }
  const children = (parentId?: string): string => {
    const entries = template.project.layers.filter(layer => layer.groupId === parentId).map(layer => ({ index: template.project.layers.indexOf(layer), xml: layerSvg(layer) }))
    for (const group of (template.project.groups ?? []).filter(group => group.parentId === parentId)) {
      const descendants = new Set([group.id])
      for (let i = 0; i < (template.project.groups?.length ?? 0); i++) {
        for (const child of template.project.groups ?? []) if (child.parentId && descendants.has(child.parentId)) descendants.add(child.id)
      }
      const index = template.project.layers.findIndex(layer => layer.groupId && descendants.has(layer.groupId))
      entries.push({ index, xml: `<g id="${escape(group.id)}">${children(group.id)}</g>` })
    }
    return entries.sort((a,b) => a.index - b.index).map(entry => entry.xml).join('')
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}"><metadata id="buyi-resource">${escape(JSON.stringify(resource))}</metadata>${children()}</svg>`
}

export function exportResourceSvg(resource: DesignerResource) {
  saveBlob(new Blob([resourceSvg(resource)], { type: 'image/svg+xml' }), '布间原创素材.svg')
}

export function resourceFromSvg(text: string) {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) throw new Error('SVG 包含外部定义。')
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (xml.querySelector('parsererror')) throw new Error('SVG 格式无效。')
  const metadata = xml.querySelector('metadata[id="buyi-resource"]')
  const content = metadata?.textContent
  metadata?.remove()
  readSvg(new XMLSerializer().serializeToString(xml), '素材.svg', defaultArtboard, 'brick', true)
  return content ? parseResource(content) : undefined
}

export async function thumbnailFromFile(file: File) {
  if (file.size > 8_000_000 || !['image/png', 'image/webp'].includes(file.type)) throw new Error('缩略图请选择 8 MB 以内的 PNG 或 WebP。')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas'), scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally { bitmap.close() }
}

