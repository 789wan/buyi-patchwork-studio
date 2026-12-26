import presets from './presets.json'
import custom from './custom.json'
import { burlapTileFor } from './burlap'
import { makeTile, hexRgb } from './weave'
import { checkTileFor } from './check'
import { defaultArtboard, makePatch, STITCH_DEFAULTS, type Motif, type Patch, type Project, type StitchKind, type Textile } from '../editor/model'
import { handDrawnLine } from '../geometry/drawing'
import { motifs } from '../resources/library'
export { motifs } from '../resources/library'

const [tomato, leaf, blossom, calyx, vine] = ['tomato','leaf','blossom','calyx','vine'].map(id=>motifs.find(m=>m.id===id)!)
const recipe = presets.recipe as [string,string,[number,number,number],string,number][]

export const builtinTiles = new Map<string, CanvasImageSource>()
export const textiles: Textile[] = recipe.map(([id, name, rgb, pattern,seed]) => {
  const canvas = makeTile([...rgb], pattern, seed)
  const tile = canvas.toDataURL('image/png')
  builtinTiles.set(tile, canvas)
  const color = '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('')
  return { id, name, tile, representativeColor: color,
    ...(pattern === 'check' ? {check: {color, background:'#f8e6c7', seed}} : {}) }
})
const burlap = burlapTileFor('#ede1cd')
const burlapTile = burlap.toDataURL('image/png')
builtinTiles.set(burlapTile, burlap)
textiles.push({ id: 'burlap-light', name: '浅色粗麻布', tile: burlapTile, representativeColor: '#ede1cd' })

const checkPresets = presets.checks as [string,string,string,number][]
checkPresets.forEach(([id,name,color,seed])=>{
  const check = {color,background:'#f3ecdf',seed}
  const canvas=checkTileFor(check), tile=canvas.toDataURL('image/png')
  builtinTiles.set(tile,canvas)
  const a=hexRgb(color), b=hexRgb(check.background)
  textiles.push({id,name,tile,check,representativeColor:'#'+a.map((v,i)=>Math.round((v+b[i])/2).toString(16).padStart(2,'0')).join('')})
})

export const fabricReady = (custom as Textile[]).map(item=>{
  const image=new Image()
  textiles.push(item)
  return new Promise<void>((resolve,reject)=>{
    image.onload=()=>{builtinTiles.set(item.tile,image);resolve()}
    image.onerror=()=>reject(Error('无法加载布料 '+item.name))
    image.src=item.tile
  })
})

type Piece = {
  motif: Motif
  name: string
  cloth: string
  x: number
  y: number
  scale: number
  angle: number
  kind?: StitchKind
  ink?: string
  flip?: boolean
  inset?: number
}

const design: Piece[] = [
  { motif: vine, name: '藤茎', cloth: 'olive', x: 453, y: 383, scale: 1.32, angle: 23, kind: 'back', ink: '#b7ac72', inset: 2 },
  { motif: leaf, name: '左上叶片', cloth: 'olive', x: 374, y: 286, scale: 1.32, angle: 31, flip: true },
  { motif: leaf, name: '远端枝叶', cloth: 'sage', x: 610, y: 175, scale: 1.02, angle: -31 },
  { motif: leaf, name: '左侧枝叶', cloth: 'sage', x: 346, y: 430, scale: 1.24, angle: -3, flip: true },
  { motif: leaf, name: '右侧枝叶', cloth: 'olive', x: 540, y: 445, scale: 1.35, angle: 26 },
  { motif: leaf, name: '底部枝叶', cloth: 'sage', x: 387, y: 537, scale: 1.13, angle: -17, flip: true },
  { motif: tomato, name: '金色小番茄', cloth: 'gold', x: 438, y: 307, scale: 0.83, angle: 16, kind: 'overcast', ink: '#ffe0a3' },
  { motif: calyx, name: '金果果蒂', cloth: 'olive', x: 436, y: 266, scale: 0.63, angle: -14, kind: 'back', ink: '#a9a96b' },
  { motif: tomato, name: '陶红番茄', cloth: 'coral', x: 605, y: 328, scale: 1.02, angle: 13, kind: 'back', ink: '#f4c894' },
  { motif: calyx, name: '陶红果蒂', cloth: 'sage', x: 611, y: 273, scale: 0.83, angle: 13, ink: '#e3c897' },
  { motif: tomato, name: '番茄果实', cloth: 'brick', x: 328, y: 480, scale: 1.48, angle: -15, ink: '#f4d5a3', inset: 11 },
  { motif: calyx, name: '主果果蒂', cloth: 'olive', x: 320, y: 410, scale: 1.02, angle: -14, ink: '#c2ba81' },
  { motif: blossom, name: '奶油色小花', cloth: 'cream', x: 561, y: 156, scale: 0.54, angle: 12, kind: 'back', ink: '#d3a45f' },
  { motif: blossom, name: '旁枝小花', cloth: 'cream', x: 533, y: 523, scale: 0.49, angle: 25, kind: 'back', ink: '#c9a05f' },
]

export function sampleProject(): Project {
  const patches = design.map(({ motif, name, cloth, x, y, scale, angle, kind = 'running', ink, flip = false, inset }): Patch => {
    const patch = makePatch(motif, cloth, x, y)
    return {
      ...patch,
      name,
      transform: { ...patch.transform, scale, angle, flipX: flip },
      stitch: {
        ...patch.stitch, ...STITCH_DEFAULTS[kind], kind,
        width: motif === vine || motif === blossom ? 1.05 : 1.45,
        inset: inset ?? (motif === calyx || motif === blossom ? 3 : motif === leaf ? 5 : 9),
        color: ink ?? '#d8cc8f',
      },
    }
  })
  const leafMatrix = new DOMMatrix().translate(540, 445).rotate(26).scale(1.35)
  const veins = [
    { name: '主叶脉', points: [[-48, 15], [-21, 9], [7, 1], [34, -5], [55, -11]] },
    { name: '上侧叶脉', points: [[-13, 7], [-17, -6], [-17, -16]] },
    { name: '下侧叶脉', points: [[15, -1], [22, 7], [31, 13]] },
  ].flatMap(({ name, points }, index) => {
    const curve = points.map(([x, y]) => leafMatrix.transformPoint({ x, y }))
    const line = handDrawnLine(curve, {
      kind: 'back', width: index === 0 ? 1.85 : 1.45, color: '#e7d398', length: 6, gap: 1,
    }, name)
    return line ? [line] : []
  })
  return { schemaVersion: 7, artboard: defaultArtboard, motifs, textiles, layers: [...patches, ...veins] }
}
