import { normalizePath, prepareLine, prepareMotif } from './paths'
import type { EmbroideryPath } from '../editor/model'

const cache = new WeakMap<EmbroideryPath, ReturnType<typeof prepare>>()

function prepare(path: EmbroideryPath) {
  const geometry = normalizePath(path.path, new DOMMatrix(), path.closed)
  if (geometry.width > 2048 || geometry.height > 2048 || Math.abs(geometry.x) > 2048 || Math.abs(geometry.y) > 2048) {
    throw new Error('专用针迹路径应使用图层局部坐标，尺寸和偏移须在 2048 像素以内。')
  }
  return { ...geometry,
    shape: path.closed ? prepareMotif({ id: path.id, name: path.name, path: geometry.path, fillRule: path.fillRule }) : undefined,
    line: path.closed ? undefined : prepareLine({ path: geometry.path }),
  }
}

export function embroideryGeometry(path: EmbroideryPath) {
  const existing = cache.get(path)
  if (existing) return existing
  const geometry = prepare(path)
  cache.set(path, geometry)
  return geometry
}
