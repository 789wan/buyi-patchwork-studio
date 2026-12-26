import type { CheckSettings, FabricSettings, Textile } from '../editor/model'
import { makeTile, hexRgb } from './weave'

const cache = new Map<string, HTMLCanvasElement>()
export function checkTileFor(check: CheckSettings) {
  const key=check.color+'/'+check.background+'/'+check.seed
  const hit=cache.get(key)
  if(hit)return hit
  const tile=makeTile(hexRgb(check.color),'check',check.seed,check)
  if(cache.size>=24)cache.delete(cache.keys().next().value!)
  cache.set(key,tile)
  return tile
}

export function fabricTile(fabric: FabricSettings, textile: Textile, tiles: ReadonlyMap<string,CanvasImageSource>) {
  return fabric.check ? checkTileFor(fabric.check) : tiles.get(textile.tile)
}
