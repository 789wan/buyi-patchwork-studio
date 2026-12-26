import { Path, Point, util } from 'fabric/es'
import { isPatch, type Patch, type Project } from '../editor/model'
import { mmPerUnit } from '../editor/physical'
import { prepareMotif } from './paths'

export const PAPER_SIZES = [
 {id:'a4',name:'A4',width:210,height:297},
 {id:'a3',name:'A3',width:297,height:420},
 {id:'letter',name:'US Letter',width:215.9,height:279.4},
] as const
export type PaperId = typeof PAPER_SIZES[number]['id']
type Commands = ReturnType<typeof util.makePathSimpler>
export interface PaperPiece {id:string;number:string;name:string;width:number;height:number;path:string;commands:Commands}
interface Rect {x:number;y:number;width:number;height:number}
export interface PaperPage {pieces:{piece:PaperPiece;x:number;y:number}[];calibration?:{x:number;y:number}}
export interface PaperPlan {paper:typeof PAPER_SIZES[number];pieces:PaperPiece[];pages:PaperPage[];oversized:PaperPiece[];skipped:number}
export const PAPER_MARGIN=10, PAPER_TOP=24, LABEL_HEIGHT=6, CUT_GAP=6

/** Full, unclipped source path. Layer translation is discarded for packing; scale, rotation and mirrors stay. */
export function paperOutline(project:Project,layer:Patch):Omit<PaperPiece,'number'>{
 const motif=project.motifs.find(m=>m.id===layer.motifId)
 if(!motif)throw Error('布片缺少矢量轮廓：'+layer.name)
 prepareMotif(motif)
 const unit=mmPerUnit(project.artboard),t=layer.transform
 const matrix=new DOMMatrix().rotate(t.angle).scale(t.scale*(t.flipX?-1:1)*unit,t.scale*(t.flipY?-1:1)*unit)
 const transformed=util.transformPath(util.makePathSimpler(util.parsePath(motif.path)),[matrix.a,matrix.b,matrix.c,matrix.d,0,0],new Point())
 const bounds=new Path(transformed),width=bounds.width,height=bounds.height
 if(!Number.isFinite(width+height)||width<=0||height<=0)throw Error('布片轮廓尺寸无效：'+layer.name)
 const commands=util.transformPath(transformed,[1,0,0,1,-bounds.pathOffset.x+width/2,-bounds.pathOffset.y+height/2],new Point())
 return {id:layer.id,name:layer.name,width,height,commands,path:util.joinPath(commands,6)}
}

function subtract(free:Rect[],occupied:Rect):Rect[]{
 const result:Rect[]=[]
 for(const r of free){const right=r.x+r.width,bottom=r.y+r.height,ox=occupied.x+occupied.width,oy=occupied.y+occupied.height
  if(occupied.x>=right||ox<=r.x||occupied.y>=bottom||oy<=r.y){result.push(r);continue}
  if(occupied.x>r.x)result.push({x:r.x,y:r.y,width:occupied.x-r.x,height:r.height})
  if(ox<right)result.push({x:ox,y:r.y,width:right-ox,height:r.height})
  if(occupied.y>r.y)result.push({x:r.x,y:r.y,width:r.width,height:occupied.y-r.y})
  if(oy<bottom)result.push({x:r.x,y:oy,width:r.width,height:bottom-oy})
 }
 return result.filter((a,i)=>a.width>.00001&&a.height>.00001&&!result.some((b,j)=>i!==j&&b.x<=a.x&&b.y<=a.y&&b.x+b.width>=a.x+a.width&&b.y+b.height>=a.y+a.height&&(b.width*b.height>a.width*a.height||j<i)))
}

export function makePaperPlan(project:Project,paperId:PaperId='a4'):PaperPlan{
 const paper=PAPER_SIZES.find(p=>p.id===paperId)
 if(!paper)throw Error('请选择有效的纸张规格。')
 const patches=project.layers.filter(isPatch),pieces=patches.map((layer,i)=>({...paperOutline(project,layer),number:'P'+String(i+1).padStart(2,'0')}))
 const width=paper.width-2*PAPER_MARGIN,height=paper.height-PAPER_TOP-PAPER_MARGIN
 const oversized=pieces.filter(p=>p.width>width+.000001||p.height+LABEL_HEIGHT>height+.000001)
 const pages:PaperPage[]=[],spaces:Rect[][]=[]
 const valid=pieces.filter(p=>!oversized.includes(p))
 const items:{piece?:PaperPiece;width:number;height:number;order:number}[]=valid.map((p,i)=>({piece:p,width:Math.max(9,p.width),height:p.height+LABEL_HEIGHT,order:i}))
 // A single calibration box participates in the same simple rectangle packing as the pieces.
 if(valid.length)items.push({width:56,height:64,order:pieces.length})
 items.sort((a,b)=>b.height-a.height||b.width-a.width||a.order-b.order)
 for(const item of items){
  let page=-1,space:Rect|undefined
  for(let i=0;i<spaces.length;i++){space=spaces[i].filter(r=>r.width+.000001>=item.width&&r.height+.000001>=item.height).sort((a,b)=>a.y-b.y||a.x-b.x)[0];if(space){page=i;break}}
  if(!space){page=pages.length;pages.push({pieces:[]});space={x:PAPER_MARGIN,y:PAPER_TOP,width,height};spaces.push([space])}
  const x=space.x,y=space.y
  if(item.piece)pages[page].pieces.push({piece:item.piece,x,y})
  else pages[page].calibration={x,y}
  spaces[page]=subtract(spaces[page],{x:x-CUT_GAP,y:y-CUT_GAP,width:item.width+2*CUT_GAP,height:item.height+2*CUT_GAP})
 }
 return {paper,pieces,pages,oversized,skipped:project.layers.length-patches.length}
}
