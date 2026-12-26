import { Path, Point, util } from 'fabric/es'
import { LIMITS, type LineGeometry, type Motif } from '../editor/model'

const SVG_NS = 'http://www.w3.org/2000/svg'
const motifCache = new WeakMap<Motif, PreparedMotif>()
const lineCache = new WeakMap<LineGeometry, PreparedLine>()

type Commands = ReturnType<typeof util.makePathSimpler>

export interface Contour {
  path: SVGPathElement
  length: number
}

export interface Outline {
  path: Path2D
  contours: Contour[]
}

export interface PreparedMotif extends Outline {
  width: number
  height: number
}

export interface PreparedLine {
  contours: Contour[]
  length: number
  width: number
  height: number
}

function splitClosed(commands: Commands): Commands[] {
  const contours: Commands[] = []
  let current: Commands = []
  for (const command of commands) {
    if (command[0] === 'M' && current.length) throw new Error('SVG 中包含未闭合的轮廓。')
    current.push(command)
    if (command[0] === 'Z') {
      if (current[0][0] !== 'M' || current.length < 3) throw new Error('SVG 中存在无效的轮廓。')
      contours.push(current)
      current = []
    }
  }
  if (current.length) throw new Error('SVG 中包含未闭合的轮廓。')
  if (!contours.length || contours.length > LIMITS.contours) throw new Error('图案轮廓数量超出原型范围。')
  return contours
}

function splitOpen(commands: Commands): Commands[] {
  const paths: Commands[] = []
  for (const command of commands) {
    if (command[0] === 'M') paths.push([command])
    else if (command[0] === 'Z') throw new Error('线绣笔画应使用开放路径。')
    else paths.at(-1)?.push(command)
  }
  if (!paths.length || paths.length > LIMITS.contours || paths.some((path) => path.length < 2)) {
    throw new Error('线绣笔画无效或数量过多。')
  }
  return paths
}

function pathCommands(path: string, closed = true) {
  if (path.length > LIMITS.pathChars || !/^[a-z\d\s.,+\-]+$/i.test(path) || /[^aAcCeEhHlLmMqQsStTvVzZ\d\s.,+\-]/.test(path)) {
    throw new Error('SVG 路径语法超出支持范围。')
  }
  const parsed = util.parsePath(path)
  if (!parsed.length || parsed[0][0].toUpperCase() !== 'M' || parsed.some((command) =>
    command.slice(1).some((value) => !Number.isFinite(value) || Math.abs(Number(value)) > 1_000_000))) {
    throw new Error('SVG 路径坐标无效。')
  }
  const commands = util.makePathSimpler(parsed)
  if (commands.length > LIMITS.pathSegments) throw new Error('图案的路径节点过多。')
  if (closed) splitClosed(commands)
  else splitOpen(commands)
  return commands
}

export function normalizePath(path: string, matrix: DOMMatrixReadOnly, closed = true) {
  const commands = pathCommands(path, closed)
  const transformed = util.transformPath(commands, [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f], new Point())
  const bounds = new Path(transformed)
  const minDimension = closed ? Math.min(bounds.width, bounds.height) : Math.max(bounds.width, bounds.height)
  if (!Number.isFinite(bounds.width + bounds.height) || minDimension < 0.001) {
    throw new Error('图案的尺寸太小或轮廓无面积。')
  }
  const ratio = Math.min(1, 600 / Math.max(bounds.width, bounds.height))
  const local = util.transformPath(transformed, [
    ratio, 0, 0, ratio, -bounds.pathOffset.x * ratio, -bounds.pathOffset.y * ratio,
  ], new Point())
  return {
    path: util.joinPath(local, 4),
    x: bounds.pathOffset.x,
    y: bounds.pathOffset.y,
    width: bounds.width,
    height: bounds.height,
    ratio,
  }
}

export function measureContour(d: string): Contour {
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', d)
  return { path, length: path.getTotalLength() }
}

export function prepareMotif(motif: Motif): PreparedMotif {
  const cached = motifCache.get(motif)
  if (cached) return cached
  const commands = pathCommands(motif.path)
  const bounds = new Path(commands)
  if (Math.min(bounds.width, bounds.height) < 0.001 || Math.max(bounds.width, bounds.height) > 2048 ||
      Math.abs(bounds.pathOffset.x) > 0.01 || Math.abs(bounds.pathOffset.y) > 0.01) {
    throw new Error('工程图案的几何尺寸或原点无效。')
  }
  const contours = splitClosed(commands).map((subpath) => measureContour(util.joinPath(subpath)))
  const result = { path: new Path2D(motif.path), contours, width: bounds.width, height: bounds.height }
  motifCache.set(motif, result)
  return result
}

export function prepareLine(geometry: LineGeometry): PreparedLine {
  const cached = lineCache.get(geometry)
  if (cached) return cached
  const commands = pathCommands(geometry.path, false)
  const bounds = new Path(commands)
  const contours = splitOpen(commands).map((path) => measureContour(util.joinPath(path)))
  const length = contours.reduce((total, contour) => total + contour.length, 0)
  if (!Number.isFinite(length) || length < 0.1 ||
      Math.max(bounds.width, bounds.height) > 2048 ||
      Math.abs(bounds.pathOffset.x) > 0.01 || Math.abs(bounds.pathOffset.y) > 0.01) {
    throw new Error('线绣的几何尺寸或原点无效。')
  }
  const result = { contours, length, width: bounds.width, height: bounds.height }
  lineCache.set(geometry, result)
  return result
}
