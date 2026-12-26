export type ResourceType = 'element' | 'pattern'

export interface ResourceCategory {
  id: string
  name: string
}

export interface Resource {
  id: string
  name: string
  type: ResourceType
  categoryId: string
  thumbnailPath: string
  // Legacy elements use SVG, patterns use template JSON; resource packages retain full layered designs.
  dataPath: string
  dataFormat?: 'resource'
  textileId?: string
  letter?: string
}
