import type { Artboard, Reference } from '../editor/model'
import { LIMITS } from '../editor/model'
import { rasterType } from './textile'

const maxSide = 1536
export const maxReferenceChars = 14_000_000
const cache = new WeakMap<Reference['asset'], HTMLImageElement>()

// Rebuild only inert SVG primitives. Never attach file nodes or load the source URL.
const tags = new Set('svg g path rect circle ellipse polygon polyline line title desc text tspan defs linearGradient radialGradient stop clipPath mask'.split(' '))
const attributes = new Set(('id d points x y dx dy x1 x2 y1 y2 cx cy r rx ry fx fy width height viewBox preserveAspectRatio transform ' +
  'fill stroke color fill-rule stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset ' +
  'opacity fill-opacity stroke-opacity clip-rule clip-path mask gradientUnits gradientTransform offset stop-color stop-opacity ' +
  'font-size font-family font-weight text-anchor display visibility').split(' '))

function safeSvg(text: string) {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) throw new Error('请移除 SVG 外部定义。')
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = xml.documentElement
  if (root.localName !== 'svg' || xml.querySelector('parsererror')) throw new Error('SVG 文件无效。')
  const unsupported = new Error('底稿不支持脚本、外部引用或此 SVG 效果，请先另存为 PNG。')
  let count = 0
  function copy(node: Element, depth: number): SVGElement {
    const tag = node.localName
    if (!tags.has(tag) || depth > 40 || ++count > 3000) throw unsupported
    const out = document.createElementNS('http://www.w3.org/2000/svg', tag)
    function set(key: string, value: string) {
      if (!attributes.has(key) || /[\\/*]/.test(value) ||
          (/url\s*\(/i.test(value) && !/^url\(#[\w.-]+\)$/i.test(value))) throw unsupported
      out.setAttribute(key, value)
    }
    for (const {name,value} of node.attributes) {
      if (['xmlns','xmlns:xlink','version','xml:space','class'].includes(name) || name.startsWith('data-')) continue
      if (name === 'style') {
        for (const entry of value.split(';').filter(part => part.trim())) {
          const index = entry.indexOf(':')
          if (index < 1) throw unsupported
          set(entry.slice(0,index).trim(),entry.slice(index+1).trim())
        }
      } else set(name,value)
    }
    for (const child of node.childNodes) {
      if (child instanceof Element) out.append(copy(child,depth+1))
      else if (child.nodeType === 3) out.append(child.textContent ?? '')
    }
    return out
  }
  const svg = copy(root,0)
  const box = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  const size = (key:string, fallback:number) => {
    const raw = root.getAttribute(key)
    return !raw || raw.endsWith('%') ? fallback : Number(raw.replace(/px$/,''))
  }
  const w = size('width',box?.[2] ?? 300), h = size('height',box?.[3] ?? 150)
  if (!(w > 0 && h > 0 && Math.max(w,h) <= 1e6)) throw unsupported
  if (!box) svg.setAttribute('viewBox', '0 0 '+w+' '+h)
  const factor = maxSide / Math.max(w,h)
  svg.setAttribute('width',String(Math.max(1,Math.round(w*factor))))
  svg.setAttribute('height',String(Math.max(1,Math.round(h*factor))))
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
}

async function decode(src:string) {
  const image = new Image()
  image.src = src
  try { await image.decode() } catch { throw new Error('无法读取底稿，请检查图片格式。') }
  return image
}

export async function loadReference(asset: Reference['asset']) {
  const prefix = 'data:image/png;base64,'
  const data = asset.png
  if (!data.startsWith(prefix) || data.length > maxReferenceChars) throw new Error('底稿资源无效。')
  const header = Uint8Array.from(atob(data.slice(prefix.length,prefix.length+32)), c=>c.charCodeAt(0))
  const view = new DataView(header.buffer)
  if (header.length !== 24 || rasterType(header) !== 'image/png' ||
      Math.max(view.getUint32(16),view.getUint32(20)) > maxSide) throw new Error('底稿尺寸或格式无效。')
  const image = await decode(data)
  cache.set(asset,image)
}

export async function importReference(file:File, board:Artboard): Promise<Reference> {
  if (file.size > LIMITS.textileBytes) throw new Error('底稿图片不能超过 18 MB。')
  const type = rasterType(new Uint8Array(await file.slice(0,12).arrayBuffer()))
  let image: HTMLImageElement
  if (type) {
    const url = URL.createObjectURL(file.slice(0,file.size,type))
    try {
      image = new Image()
      await new Promise<void>((resolve,reject)=>{
        image.onload = ()=>resolve()
        image.onerror = ()=>reject(new Error('底稿图片无法读取。'))
        image.src = url
      })
      if (image.naturalWidth * image.naturalHeight > 40_000_000) throw new Error('请将底稿缩小至 4000 万像素以内。')
    } finally { URL.revokeObjectURL(url) }
  } else {
    if (import.meta.env.MODE === 'xhs') throw new Error('请选择 PNG、JPG 或 WebP 图片。')
    if (!/\.svg$/i.test(file.name) && file.type !== 'image/svg+xml') throw new Error('请选择 PNG、JPG、WebP 或 SVG。')
    if (file.size > LIMITS.svgBytes) throw new Error('SVG 不能超过 500 KB。')
    image = await decode(safeSvg(await file.text()))
  }
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight))
  canvas.width = Math.max(1,Math.round(image.naturalWidth*ratio))
  canvas.height = Math.max(1,Math.round(image.naturalHeight*ratio))
  canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height)
  const blob = await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('无法保存底稿。'))))
  const png = await new Promise<string>((resolve,reject)=>{
    const reader = new FileReader()
    reader.onload = ()=>resolve(String(reader.result))
    reader.onerror = ()=>reject(reader.error)
    reader.readAsDataURL(blob)
  })
  const asset = {png}
  await loadReference(asset)
  return {asset,x:board.width/2,y:board.height/2,width:Math.min(board.width,board.height*canvas.width/canvas.height),
    scale:.65,angle:0,opacity:.4,locked:true,visible:true}
}

export function drawReference(ctx:CanvasRenderingContext2D, ref?:Reference) {
  if (!ref?.visible || !ref.opacity) return
  const image = cache.get(ref.asset)
  if (!image) return
  const w = ref.width*ref.scale, h = w*image.naturalHeight/image.naturalWidth
  ctx.save()
  ctx.translate(ref.x,ref.y)
  ctx.rotate(ref.angle*Math.PI/180)
  ctx.globalAlpha = ref.opacity
  ctx.drawImage(image,-w/2,-h/2,w,h)
  ctx.restore()
}

export function referenceBounds(ref: Reference) {
  const image = cache.get(ref.asset)
  if (!image) return undefined
  const w = ref.width * ref.scale, h = w * image.naturalHeight / image.naturalWidth
  const angle = ref.angle * Math.PI / 180
  const width = Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle))
  const height = Math.abs(w * Math.sin(angle)) + Math.abs(h * Math.cos(angle))
  return { x: ref.x - width / 2, y: ref.y - height / 2, width, height }
}
