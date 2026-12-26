import { util } from 'fabric/es'
import { defaultLineBrush, isPatch, LIMITS, makePatch, newId, type Artboard, type Motif, type Layer, type LayerGroup, type VectorStroke } from '../editor/model'
import { usedGroups } from '../editor/groups'
import { normalizePath, prepareLine, prepareMotif } from '../geometry/paths'

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
const LENGTH = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(?:px)?$/i

function numbers(value: string) {
  const parts = value.trim().split(/[\s,]+/).filter(Boolean)
  if (parts.some((part) => !NUMBER.test(part) || !Number.isFinite(+part) || Math.abs(+part) > 1_000_000)) {
    throw new Error('SVG 中包含不支持的坐标或变换。')
  }
  return parts.map(Number)
}

function length(element: Element, key: string, fallback = 0) {
  const raw = element.getAttribute(key)
  if (raw === null) return fallback
  const match = LENGTH.exec(raw.trim())
  if (!match || Math.abs(+match[1]) > 1_000_000) throw new Error(`SVG 的 ${key} 只接受数字或 px。`)
  return +match[1]
}

function transform(value: string | null) {
  let matrix = new DOMMatrix()
  if (!value) return matrix
  const chunks = Array.from(value.matchAll(/([A-Za-z]+)\s*\(([^()]*)\)/g))
  if (!chunks.length || value.replace(/([A-Za-z]+)\s*\(([^()]*)\)/g, '').replace(/[\s,]/g, '')) {
    throw new Error('SVG 的变换格式无效。')
  }
  for (const [, name, raw] of chunks) {
    const values = numbers(raw)
    const [a, b = 0, c = 0] = values
    let next: DOMMatrix
    if (name === 'matrix' && values.length === 6) next = new DOMMatrix(values)
    else if (name === 'translate' && [1, 2].includes(values.length)) next = new DOMMatrix().translate(a, b)
    else if (name === 'scale' && [1, 2].includes(values.length)) next = new DOMMatrix().scale(a, values.length === 2 ? b : a)
    else if (name === 'rotate' && [1, 3].includes(values.length)) next = new DOMMatrix().translate(b, c).rotate(a).translate(-b, -c)
    else if (name === 'skewX' && values.length === 1) next = new DOMMatrix().skewX(a)
    else if (name === 'skewY' && values.length === 1) next = new DOMMatrix().skewY(a)
    else throw new Error(`SVG 变换 ${name} 的参数无效。`)
    matrix = matrix.multiply(next)
  }
  return matrix
}

function viewport(element: Element) {
  const viewBox = element.getAttribute('viewBox')
  if (!viewBox) return new DOMMatrix()
  const values = numbers(viewBox)
  const [x, y, width, height] = values
  if (values.length !== 4 || width <= 0 || height <= 0) throw new Error('SVG 的 viewBox 无效。')
  const viewportWidth = length(element, 'width', width)
  const viewportHeight = length(element, 'height', height)
  if (viewportWidth <= 0 || viewportHeight <= 0) throw new Error('SVG 的画幅无效。')
  const xScale = viewportWidth / width
  const yScale = viewportHeight / height
  const align = (element.getAttribute('preserveAspectRatio') || 'xMidYMid meet').trim()
  if (align === 'none') return new DOMMatrix().scale(xScale, yScale).translate(-x, -y)
  const match = /^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+(meet|slice))?$/.exec(align)
  if (!match) throw new Error('SVG 的画幅比例设置超出支持范围。')
  const scale = match[3] === 'slice' ? Math.max(xScale, yScale) : Math.min(xScale, yScale)
  const anchors = { Min: 0, Mid: 0.5, Max: 1 } as const
  return new DOMMatrix()
    .translate((viewportWidth - width * scale) * anchors[match[1] as keyof typeof anchors],
      (viewportHeight - height * scale) * anchors[match[2] as keyof typeof anchors])
    .scale(scale).translate(-x, -y)
}

function shapePath(element: Element) {
  const size = (key: string, fallback?: number) => length(element, key, fallback)
  const tag = element.localName
  if (tag === 'path') return element.getAttribute('d') ?? ''
  if (tag === 'line') return `M ${size('x1')} ${size('y1')} L ${size('x2')} ${size('y2')}`
  if (tag === 'polyline') {
    const points = numbers(element.getAttribute('points') ?? '')
    if (points.length < 4 || points.length % 2) throw new Error('SVG 折线坐标无效。')
    return `M ${points.join(' ')}`
  }
  if (tag === 'polygon') {
    const points = numbers(element.getAttribute('points') ?? '')
    if (points.length < 6 || points.length % 2) throw new Error('SVG 多边形的坐标无效。')
    return `M ${points.join(' ')} Z`
  }
  if (tag === 'circle' || tag === 'ellipse') {
    const x = size('cx'), y = size('cy')
    const rx = size(tag === 'circle' ? 'r' : 'rx'), ry = size(tag === 'circle' ? 'r' : 'ry')
    if (rx <= 0 || ry <= 0) throw new Error('SVG 圆形的半径必须大于零。')
    return `M ${x - rx} ${y} A ${rx} ${ry} 0 1 0 ${x + rx} ${y} A ${rx} ${ry} 0 1 0 ${x - rx} ${y} Z`
  }
  if (tag === 'rect') {
    const x = size('x'), y = size('y'), width = size('width'), height = size('height')
    if (width <= 0 || height <= 0) throw new Error('SVG 矩形的宽高必须大于零。')
    const dx = Math.min(width / 2, size('rx', size('ry')))
    const dy = Math.min(height / 2, size('ry', size('rx')))
    if (dx < 0 || dy < 0) throw new Error('SVG 矩形的圆角无效。')
    const right = x + width, bottom = y + height
    if (!dx || !dy) return `M ${x} ${y} H ${right} V ${bottom} H ${x} Z`
    return `M ${x + dx} ${y} H ${right - dx} A ${dx} ${dy} 0 0 1 ${right} ${y + dy} V ${bottom - dy} A ${dx} ${dy} 0 0 1 ${right - dx} ${bottom} H ${x + dx} A ${dx} ${dy} 0 0 1 ${x} ${bottom - dy} V ${y + dy} A ${dx} ${dy} 0 0 1 ${x + dx} ${y} Z`
  }
  throw new Error(`SVG 包含不支持的元素 <${tag}>。请选择闭合路径或基础形状。`)
}

const appearanceKeys = ['fill', 'stroke', 'color', 'fill-rule', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit']
const geometryKeys = ['id', 'd', 'points', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height',
  'viewBox', 'preserveAspectRatio', 'transform', 'style', 'version', 'xmlns']

function appearance(element: Element, inherited: Record<string, string>) {
  const result = { ...inherited }
  for (const key of appearanceKeys) {
    const value = element.getAttribute(key)
    if (value !== null) result[key] = value.trim()
  }
  for (const declaration of (element.getAttribute('style') ?? '').split(';').filter(value => value.trim())) {
    const [key, ...parts] = declaration.split(':')
    if (!appearanceKeys.includes(key.trim())) throw new Error(`暂不支持 SVG 样式 ${key.trim()}，请在设计软件中展开外观后导出。`)
    result[key.trim()] = parts.join(':').trim()
  }
  return result
}

function svgColor(value: string) {
  if (!CSS.supports('color', value) || /var\(|currentColor|inherit/i.test(value)) throw new Error(`SVG 颜色 ${value} 无法保留。`)
  const context = document.createElement('canvas').getContext('2d')!
  context.fillStyle = value
  const canonical = context.fillStyle
  if (/^#[0-9a-f]{6}$/i.test(canonical)) return canonical
  const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(canonical)
  if (rgb) return '#' + rgb.slice(1).map(channel => Number(channel).toString(16).padStart(2, '0')).join('')
  throw new Error('暂不支持 SVG 的透明或宽色域颜色，请使用不透明 RGB 颜色。')
}

function openContours(path: string) {
  let start = [0, 0]
  return util.joinPath(util.makePathSimpler(util.parsePath(path)).map(command => {
    if (command[0] === 'M') start = [command[1], command[2]]
    return command[0] === 'Z' ? ['L', start[0], start[1]] : command
  }) as ReturnType<typeof util.makePathSimpler>)
}

export function readSvg(text: string, filename: string, artboard: Artboard, textileId: string, full = false) {
  if (new Blob([text]).size > LIMITS.svgBytes) throw new Error('此 SVG 大于 500 KB。')
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) throw new Error('此 SVG 使用了外部定义。')
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = xml.documentElement
  if (root.localName !== 'svg' || xml.querySelector('parsererror')) throw new Error('读取失败，请选择有效的 SVG 文件。')
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (!['svg','g','path','rect','circle','ellipse','polygon','polyline','line','title','desc','metadata'].includes(element.localName)) {
      throw new Error(`SVG 元素 <${element.localName}> 暂不支持，请将文字转轮廓、展开样式并移除外部引用后导出。`)
    }
    for (const { name, localName, value } of element.attributes) {
      if (/^on/i.test(localName) || ['href','src','filter','mask','clip-path'].includes(localName) || /url\s*\(/i.test(value)) {
        throw new Error('SVG 包含事件、外部引用或无法保留的效果。')
      }
      if (name.startsWith('xmlns') || name.startsWith('data-') || name === 'xml:space') continue
      if (!appearanceKeys.includes(name) && !geometryKeys.includes(name)) throw new Error(`SVG 属性 ${name} 暂不支持，请展开外观后导出。`)
    }
  }
  const motifs: Motif[] = [], layers: Layer[] = [], groups: LayerGroup[] = []
  const shapes: ReturnType<typeof normalizePath>[] = []
  const projectName = filename.replace(/\.svg$/i, '').slice(0, 65) || '导入图案'
  const outerId = newId()
  if (full) groups.push({ id: outerId, name: projectName })
  let nodes = 0
  function visit(element: Element, parent: DOMMatrix, inherited: Record<string, string>, parentId: string | undefined, depth: number) {
    if (++nodes > 400 || depth > 25) throw new Error('SVG 的结构过于复杂。')
    const tag = element.localName
    if (['title','desc','metadata'].includes(tag)) return
    const style = appearance(element, inherited)
    const fillRule = style['fill-rule'] ?? 'nonzero'
    if (fillRule !== 'evenodd' && fillRule !== 'nonzero') throw new Error('SVG 填充规则无效。')
    let matrix = parent.multiply(transform(element.getAttribute('transform')))
    if (element === root || tag === 'g') {
      let groupId = parentId
      if (element === root) {
        if (length(root, 'x') || length(root, 'y')) throw new Error('SVG 根画幅的 x/y 偏移暂不支持。')
        matrix = matrix.multiply(viewport(element))
      } else if (full) {
        groupId = newId()
        groups.push({ id: groupId, name: (element.getAttribute('id') || 'SVG 编组').slice(0, 65), parentId })
      }
      for (const child of element.children) visit(child, matrix, style, groupId, depth + 1)
      return
    }
    if (layers.length >= LIMITS.layers) throw new Error('SVG 的图形太多。')
    const d = shapePath(element)
    let closed = true
    let shape: ReturnType<typeof normalizePath>
    try { shape = normalizePath(d, matrix) } catch (error) {
      if (!full) throw error
      closed = false
      shape = normalizePath(d, matrix, false)
    }
    const name = element.getAttribute('id')?.trim().slice(0, 65) || projectName
    const fill = tag === 'line' ? 'none' : style.fill ?? '#000000', strokeColor = style.stroke ?? 'none'
    if (full && !closed && fill !== 'none') {
      // SVG implicitly closes open filled paths. Require explicit closure to preserve editable topology.
      throw new Error('开放路径带有填色，请将填色轮廓显式闭合后导出 SVG。')
    }
    let vectorStroke: VectorStroke | undefined
    if (full && strokeColor !== 'none') {
      const sx = Math.hypot(matrix.a, matrix.b), sy = Math.hypot(matrix.c, matrix.d)
      if (Math.abs(sx - sy) > .0001 || Math.abs(matrix.a * matrix.c + matrix.b * matrix.d) > .0001) {
        throw new Error('SVG 描边含非等比缩放或倾斜，请先将描边扩展为轮廓。')
      }
      const widthRaw = style['stroke-width'] ?? '1'
      const match = LENGTH.exec(widthRaw)
      const width = match ? Number(match[1]) * sx * shape.ratio : NaN
      const cap = style['stroke-linecap'] ?? 'butt', join = style['stroke-linejoin'] ?? 'miter'
      const miterLimit = Number(style['stroke-miterlimit'] ?? 4)
      if (!Number.isFinite(width) || width < .001 || width > 2048 || !['butt','round','square'].includes(cap) ||
          !['miter','round','bevel'].includes(join) || !Number.isFinite(miterLimit) || miterLimit < 1 || miterLimit > 1000) throw new Error('SVG 描边配置无效。')
      vectorStroke = { color: svgColor(strokeColor === 'currentColor' ? style.color ?? '#000000' : strokeColor),
        width, lineCap: cap as CanvasLineCap, lineJoin: join as CanvasLineJoin, miterLimit }
    }
    if (full && fill === 'none') {
      if (!vectorStroke) return
      if (closed) shape = normalizePath(openContours(d), matrix, false)
      const geometry = { path: shape.path }
      prepareLine(geometry)
      layers.push({
        type: 'stitch-line', id: newId(), name, groupId: parentId,
        geometry, vectorStroke,
        transform: { x: shape.x, y: shape.y, scale: 1 / shape.ratio, angle: 0, flipX: false, flipY: false },
        stitch: { ...defaultLineBrush, color: vectorStroke.color, enabled: false },
      })
    } else {
      const motif: Motif = { id: newId(), name, path: shape.path, fillRule }
      prepareMotif(motif)
      motifs.push(motif)
      const patch = makePatch(motif, textileId, shape.x, shape.y)
      if (full) {
        patch.groupId = parentId
        patch.vectorFill = true
        patch.vectorStroke = vectorStroke
        patch.fabric = { ...patch.fabric, fill: 'solid', color: svgColor(fill === 'currentColor' ? style.color ?? '#000000' : fill) }
        patch.stitch.enabled = false
      }
      patch.transform.scale = 1 / shape.ratio
      layers.push(patch)
    }
    shapes.push(shape)
  }
  visit(root, new DOMMatrix(), {}, full ? outerId : undefined, 0)
  if (!layers.length) throw new Error('SVG 中没有可添加的矢量图层。')
  const left = Math.min(...shapes.map(shape => shape.x - shape.width / 2))
  const right = Math.max(...shapes.map(shape => shape.x + shape.width / 2))
  const top = Math.min(...shapes.map(shape => shape.y - shape.height / 2))
  const bottom = Math.max(...shapes.map(shape => shape.y + shape.height / 2))
  const fit = Math.min(1, artboard.width * .64 / Math.max(1, right - left), artboard.height * .64 / Math.max(1, bottom - top))
  for (const layer of layers) {
    layer.transform = { ...layer.transform, scale: layer.transform.scale * fit,
      x: artboard.width / 2 + (layer.transform.x - (left + right) / 2) * fit,
      y: artboard.height / 2 + (layer.transform.y - (top + bottom) / 2) * fit }
    if (![layer.transform.x,layer.transform.y,layer.transform.scale].every(Number.isFinite)) throw new Error('SVG 变换超出支持范围。')
    if (layer.transform.scale < LIMITS.scale.min || layer.transform.scale > LIMITS.scale.max) throw new Error('SVG 内的形状尺寸相差过大。')
  }
  return { motifs, patches: layers.filter(isPatch), layers, groups: usedGroups(groups, layers) }
}

