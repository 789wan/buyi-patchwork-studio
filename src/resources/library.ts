/// <reference types="vite/client" />
import type { Motif } from '../editor/model'
import { normalizePath } from '../geometry/paths'
import { categories, resources } from './manifest'
import type { Resource, ResourceType } from './types'

// Bundle local resources so the single-file offline edition uses the same catalog.
const files = import.meta.glob<string>('./elements/*.svg', { eager: true, query: '?raw', import: 'default' })
const covers = import.meta.glob<string>('./{patterns,packages}/*.{png,jpg,jpeg,webp,svg}', { eager: true, query: '?inline', import: 'default' })

export function listCategories() {
  return categories
}

export function listResources(type: ResourceType, categoryId: string) {
  return resources.filter(resource => resource.type === type && (!resource.letter || categoryId === 'letters' || import.meta.env.MODE !== 'xhs') && (categoryId === 'all' || resource.categoryId === categoryId))
}

function svgPath(resource: Resource) {
  const source = files[resource.dataPath]
  if (!source) throw new Error(`缺少素材文件：${resource.name}`)
  const path = new DOMParser().parseFromString(source, 'image/svg+xml').querySelector('path')
  if (!path) throw new Error(`素材缺少矢量路径：${resource.name}`)
  return path
}

export function resourceThumbnail(resource: Resource) {
  const svg = files[resource.thumbnailPath]
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : covers[resource.thumbnailPath] ?? resource.thumbnailPath
}

export const motifs: Motif[] = resources.filter(resource => resource.type === 'element' && !resource.letter && resource.dataFormat !== 'resource').map(resource => {
  const path = svgPath(resource)
  return {
    id: resource.id, name: resource.name,
    path: normalizePath(path.getAttribute('d')!, new DOMMatrix()).path,
    fillRule: path.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero',
  }
})

export function resourceMotif(resource: Resource) {
  return motifs.find(motif => motif.id === resource.id)
}

export function resourceTextile(id: string) {
  return resources.find(resource => resource.id === id)?.textileId
}

export const letterPaths: Record<string, string> = Object.fromEntries(
  resources.filter(resource => resource.type === 'element' && resource.letter)
    .map(resource => [resource.letter!, svgPath(resource).getAttribute('d')!]),
)
