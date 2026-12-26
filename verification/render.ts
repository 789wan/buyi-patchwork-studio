import { builtinTiles, motifs, textiles } from '../src/assets/catalog'
import { defaultLineBrush, makePatch, STITCH_DEFAULTS, STITCH_NAMES, type Project, type StitchKind } from '../src/editor/model'
import { prepareLine, prepareMotif } from '../src/geometry/paths'
import { seamOutline } from '../src/geometry/inset'
import { lineNeedles, patchNeedles } from '../src/geometry/stitches'
import { drawProject } from '../src/render/draw'
import { handDrawnLine } from '../src/geometry/drawing'

const canvas = document.querySelector<HTMLCanvasElement>('#sample')!
const context = canvas.getContext('2d')!
const results = document.querySelector('#results')!
const artboard = { width: canvas.width, height: canvas.height, background: '#eee6d6' }
const ring = motifs.find(({ id }) => id === 'ring')!
const kinds = Object.keys(STITCH_NAMES) as StitchKind[]
let textile = 'blue'
let angle = 0
let flip = false
let inset = 9

function project(): Project {
  const shapes = ['leaf', 'ring', 'tomato', 'calyx', 'blossom', 'leaf']
  return {
    schemaVersion: 7, artboard, motifs, textiles,
    layers: shapes.map((name, index) => {
      const patch = makePatch(motifs.find(({ id }) => id === name)!, textile, 150 + index % 3 * 300, index < 3 ? 100 : 270)
      const kind = kinds[index % 3]
      patch.stitch = { ...patch.stitch, ...STITCH_DEFAULTS[kind], kind, color: '#513524', inset }
      patch.fabric.angle = angle
      patch.transform = { ...patch.transform, flipX: flip, angle: index === 5 ? 38 : 0, scale: 1.16 }
      return patch
    }),
  }
}

function draw() { drawProject(context, project(), builtinTiles) }

document.querySelector('#controls')!.innerHTML = `
  <label>布料<select id="textile">${textiles.map(({ id, name }) => `<option value="${id}" ${id === textile ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
  <label>布纹角度<input type="range" id="angle" min="0" max="180" value="0"></label>
  <label>布边留量<input type="range" id="inset" min="0" max="24" value="9"></label>
  <label><input type="checkbox" id="mirror">水平镜像</label>
`
document.querySelector<HTMLSelectElement>('#textile')!.onchange = (event) => { textile = (event.target as HTMLSelectElement).value; draw() }
document.querySelector<HTMLInputElement>('#angle')!.oninput = (event) => { angle = +(event.target as HTMLInputElement).value; draw() }
document.querySelector<HTMLInputElement>('#inset')!.oninput = (event) => { inset = +(event.target as HTMLInputElement).value; draw() }
document.querySelector<HTMLInputElement>('#mirror')!.onchange = (event) => { flip = (event.target as HTMLInputElement).checked; draw() }

function assert(condition: boolean, description: string) {
  if (!condition) throw new Error(description)
  results.textContent += `通过 · ${description}\n`
}
function pixel(x: number, y: number) { return Array.from(context.getImageData(x, y, 1, 1).data).join(',') }
try {
  drawProject(context, { ...project(), layers: [] }, builtinTiles)
  const hole = pixel(450, 100)
  const fabric = pixel(490, 100)
  const outside = pixel(540, 100)
  draw()
  assert(pixel(450, 100) === hole && pixel(490, 100) !== fabric && pixel(540, 100) === outside, '孔洞透明、布纹填充与外边界裁切')
  const swatchPoints = [[506, 101], [512, 103], [514, 107], [515, 97], [510, 92]]
  const before = swatchPoints.map(([x, y]) => pixel(x, y))
  angle = 36
  draw()
  assert(swatchPoints.some(([x, y], index) => pixel(x, y) !== before[index]), '布纹角度在图案内部独立变化')
  angle = 0
  flip = true
  draw()
  assert(pixel(450, 100) === hole && pixel(540, 100) === outside, '镜像后孔洞与填充保持对齐')
  flip = false
  draw()
  const ringShape = prepareMotif(ring)
  assert(ringShape.contours.length === 2 && ringShape.contours.every(({ length }) => length > 100), '外轮廓和内洞分别测长')
  const insetRing = seamOutline(ringShape, 'evenodd', inset)
  assert(insetRing.contours.length === 2 &&
    context.isPointInPath(ringShape.path, 54, 0, 'evenodd') &&
    !context.isPointInPath(insetRing.path, 54, 0) &&
    !context.isPointInPath(insetRing.path, 30, 0) &&
    context.isPointInPath(insetRing.path, 42, 0),
  '外裁切边和内洞各自有留边，针迹轮廓位于布料内部')
  const circleStitch = makePatch(ring, 'blue', 0, 0).stitch
  const samples = kinds.map((kind) => {
    const { stitches: path } = patchNeedles(ringShape, 'evenodd', { ...circleStitch, kind, ...STITCH_DEFAULTS[kind] })
    let hits = 0
    let hash = 2166136261
    context.lineWidth = 2
    for (let y = -75; y <= 75; y++) {
      for (let x = -75; x <= 75; x++) {
        const covered = context.isPointInStroke(path, x, y)
        if (covered) hits++
        hash = Math.imul(hash ^ Number(covered), 16777619) >>> 0
      }
    }
    return { hits, hash }
  })
  assert(samples.every(({ hits }) => hits > 200) && new Set(samples.map(({ hash }) => hash)).size === kinds.length,
    '全部针法产生可区分的针脚轮廓')
  const plainLine = handDrawnLine([{ x: 30, y: 90 }, { x: 150, y: 90 }], defaultLineBrush)!
  const computedLine = prepareLine(plainLine.geometry)
  const { stitches } = lineNeedles(computedLine, plainLine.stitch)
  assert(computedLine.width === 120 && computedLine.height === 0 &&
    context.isPointInStroke(stitches, -59, 0) && context.isPointInStroke(stitches, 59, 0) &&
    !context.isPointInStroke(stitches, -50.5, 0), '手绘直线保留两端和针距')
  const arch = handDrawnLine([{ x: 0, y: 80 }, { x: 20, y: 0 }, { x: 70, y: 0 }, { x: 90, y: 80 }], defaultLineBrush)!
  const curve = prepareLine(arch.geometry)
  assert(!/Z/i.test(arch.geometry.path) &&
    !context.isPointInStroke(lineNeedles(curve, arch.stitch).stitches, 0, curve.height / 2),
  '手绘曲线沿笔迹缝制，端点之间没有额外的针线')
  document.body.dataset.result = 'passed'
} catch (error) {
  results.textContent += `失败 · ${String(error)}`
  document.body.dataset.result = 'failed'
  throw error
}
