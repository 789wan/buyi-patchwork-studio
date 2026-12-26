import { parseTemplate } from '../io/template'
import { parseResource, type DesignerResource } from '../io/designer'
import type { Resource } from './types'

const templates = import.meta.glob<string>('./patterns/*.json', { eager: true, query: '?raw', import: 'default' })

const packages = import.meta.glob<string>('./packages/*.buyi-resource.json', { eager: true, query: '?raw', import: 'default' })
const parsed = new Map<string, DesignerResource>()

export function resourcePackage(resource: Resource) {
  const text = packages[resource.dataPath]
  if (!text) throw new Error('原创资源包不存在。')
  let entry = parsed.get(resource.dataPath)
  if (!entry) {
    entry = parseResource(text)
    parsed.set(resource.dataPath, entry)
  }
  return entry
}

export function resourceTemplate(resource: Resource) {
  if (resource.dataFormat === 'resource') return resourcePackage(resource).template
  const text = templates[resource.dataPath]
  if (!text) throw new Error('图案模板资源不存在。')
  return parseTemplate(text)
}
