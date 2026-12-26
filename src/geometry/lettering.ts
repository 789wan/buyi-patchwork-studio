import { LIMITS, newId, type Artboard, type LayerGroup, type Motif, type StitchedLine } from '../editor/model'
import { normalizePath } from './paths'

export interface LetteringOptions { text:string; size:number; color:string }
interface Point {x:number;y:number}
interface Glyph {strokes:Point[][];advance:number}
const cache=new Map<string,Glyph>(),rasterSize=192,pad=4
const family='KaiTi, STKaiti, "Kaiti SC", cursive'
const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true})!
const distance=(p:Point,a:Point,b:Point)=>{const dx=b.x-a.x,dy=b.y-a.y,span=dx*dx+dy*dy,t=span?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/span)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)}
function simplify(points:Point[],tolerance:number):Point[]{
 if(points.length<=2)return points
 const keep=new Set([0,points.length-1]),pending=[[0,points.length-1]]
 while(pending.length){const [a,b]=pending.pop()!;let far=-1,maximum=tolerance;for(let i=a+1;i<b;i++){const d=distance(points[i],points[a],points[b]);if(d>maximum){maximum=d;far=i}}if(far>=0){keep.add(far);pending.push([a,far],[far,b])}}
 return [...keep].sort((a,b)=>a-b).map(i=>points[i])
}

/** Topology-preserving thinning: keep the middle of each pen stroke, never its two borders. */
function centerlines(alpha:Uint8ClampedArray,width:number,height:number):Point[][]{
 const mask=new Uint8Array(width*height);for(let i=0;i<mask.length;i++)mask[i]=alpha[i*4+3]>=100?1:0
 let changed=true
 while(changed){changed=false;for(let pass=0;pass<2;pass++){
  const remove:number[]=[]
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
   const i=y*width+x;if(!mask[i])continue
   const n=[mask[i-width],mask[i-width+1],mask[i+1],mask[i+width+1],mask[i+width],mask[i+width-1],mask[i-1],mask[i-width-1]],count=n.reduce((a,b)=>a+b,0)
   if(count<2||count>6)continue
   let transitions=0;for(let k=0;k<8;k++)if(!n[k]&&n[(k+1)%8])transitions++
   if(transitions!==1)continue
   if(pass===0?(n[0]*n[2]*n[4]||n[2]*n[4]*n[6]):(n[0]*n[2]*n[6]||n[0]*n[4]*n[6]))continue
   remove.push(i)
  }
  if(remove.length)changed=true;for(const i of remove)mask[i]=0
 }}
 // Avoid diagonal shortcuts where two adjacent orthogonal edges already connect pixels.
 const neighbors=(i:number)=>{const x=i%width,y=Math.floor(i/width),list:number[]=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(!dx&&!dy||x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue
  const next=i+dy*width+dx;if(!mask[next])continue
  if(dx&&dy&&(mask[i+dx]||mask[i+dy*width]))continue
  list.push(next)
 }return list}
 // Tiny terminal spurs are thinning artifacts at tapered font joins, not intentional pen strokes.
 for(let pass=0;pass<2;pass++){
  const remove=new Set<number>()
  for(let i=0;i<mask.length;i++)if(mask[i]&&neighbors(i).length===1){
   const chain=[i];let previous=-1,current=i
   while(chain.length<=5){const next=neighbors(current).filter(n=>n!==previous);if(next.length!==1){if(next.length>1&&chain.length<=5)chain.slice(0,-1).forEach(n=>remove.add(n));break}previous=current;current=next[0];chain.push(current)}
  }
  for(const i of remove)mask[i]=0
 }
 const graph=new Map<number,number[]>();for(let i=0;i<mask.length;i++)if(mask[i])graph.set(i,neighbors(i))
 const used=new Set<string>(),edge=(a:number,b:number)=>a<b?a+':'+b:b+':'+a,strokes:Point[][]=[]
 const walk=(start:number,next:number)=>{const ids=[start];let previous=start,current=next;used.add(edge(start,next))
  while(true){ids.push(current);const list=graph.get(current)!;if(list.length!==2||current===start)break;const n=list.find(n=>n!==previous)!;if(used.has(edge(current,n)))break;used.add(edge(current,n));previous=current;current=n}
  const points=ids.map(i=>({x:i%width,y:Math.floor(i/width)}))
  // Local averaging removes raster stair-steps. Endpoints and junctions stay fixed.
  for(let pass=0;pass<2;pass++){const copy=points.map(p=>({...p}));for(let i=1;i<points.length-1;i++)points[i]={x:copy[i].x*.5+(copy[i-1].x+copy[i+1].x)*.25,y:copy[i].y*.5+(copy[i-1].y+copy[i+1].y)*.25}}
  const reduced=simplify(points,.65);if(reduced.length>=2)strokes.push(reduced)
 }
 for(const [i,list]of graph)if(list.length!==2){if(!list.length)strokes.push([{x:i%width-.7,y:Math.floor(i/width)},{x:i%width+.7,y:Math.floor(i/width)}]);for(const next of list)if(!used.has(edge(i,next)))walk(i,next)}
 for(const [i,list]of graph)for(const next of list)if(!used.has(edge(i,next)))walk(i,next)
 return strokes
}
function glyph(character:string):Glyph{
 const old=cache.get(character);if(old){cache.delete(character);cache.set(character,old);return old}
 context.font=rasterSize+'px '+family;const metrics=context.measureText(character)
 const left=metrics.actualBoundingBoxLeft,right=metrics.actualBoundingBoxRight,ascent=metrics.actualBoundingBoxAscent,descent=metrics.actualBoundingBoxDescent
 const width=Math.max(1,Math.ceil(left+right)+pad*2),height=Math.max(1,Math.ceil(ascent+descent)+pad*2)
 if(width>768||height>768)throw Error('字符尺寸异常，请更换字符。')
 canvas.width=width;canvas.height=height;context.font=rasterSize+'px '+family;context.fillStyle='#000';context.textBaseline='alphabetic';context.fillText(character,pad+left,pad+ascent)
 const strokes=centerlines(context.getImageData(0,0,width,height).data,width,height).map(stroke=>stroke.map(p=>({x:(p.x-pad-left)/rasterSize,y:(p.y-pad-ascent)/rasterSize})))
 if(!strokes.length&&!/\s/u.test(character))throw Error('当前系统字体不能生成“'+character+'”的笔画，请更换字符。')
 const result={strokes,advance:metrics.width/rasterSize};if(cache.size>=128)cache.delete(cache.keys().next().value!);cache.set(character,result);return result
}
const coordinate=(n:number)=>Number(n.toFixed(3))
const point=(p:Point)=>coordinate(p.x)+' '+coordinate(p.y)
function strokePath(points:Point[]){
 let path='M '+point(points[0])
 for(let i=0;i<points.length-1;i++){
  const a=points[i],b=points[i+1],closed=points[0].x===points.at(-1)!.x&&points[0].y===points.at(-1)!.y,previous=points[i-1]??(closed?points.at(-2)!:a),next=points[i+2]??(closed?points[1]:b),span=Math.hypot(b.x-a.x,b.y-a.y),tangent=(from:Point,to:Point)=>{const dx=to.x-from.x,dy=to.y-from.y,ratio=Math.min(.16,span*.3/Math.max(.001,Math.hypot(dx,dy)));return{x:dx*ratio,y:dy*ratio}},u=tangent(previous,b),v=tangent(a,next)
  path+=' C '+point({x:a.x+u.x,y:a.y+u.y})+' '+point({x:b.x-v.x,y:b.y-v.y})+' '+point(b)
 }
 return path
}

/** Save single pen strokes as ordinary editable open line geometry; no font is needed to reopen. */
export function makeLettering(options:LetteringOptions,board:Artboard,_textileId?:string):{motifs:Motif[];layers:StitchedLine[];groups:LayerGroup[]}{
 const text=options.text.normalize('NFC').replace(/\r\n?/g,'\n').trim()
 if(!text)throw Error('请先输入要刺绣的文字。')
 const characters=Array.from(text)
 if(characters.filter(c=>!/[\s]/u.test(c)).length>24||text.length>96||text.split('\n').length>3)throw Error('每次最多24个字，支持最多3行。')
 if(/[\p{Extended_Pictographic}\p{Control}]/u.test(text.replace(/\n/g,'')))throw Error('请输入文字、字母、数字或常用标点，暂不支持表情。')
 if(!Number.isFinite(options.size)||options.size<24||options.size>180)throw Error('字高应在24—180px之间。')
 if(!/^#[0-9a-f]{6}$/i.test(options.color))throw Error('请选择有效的绣线颜色。')
 const placed:{strokes:Point[][];character:string}[]=[];let x=0,line=0,index=0
 for(const character of characters){if(character==='\n'){x=0;line++;continue}const g=glyph(character),seed=character.codePointAt(0)!+index++*37,angle=Math.sin(seed*1.71)*.018,scale=1+Math.sin(seed*.73)*.009,c=Math.cos(angle)*scale,s=Math.sin(angle)*scale
  const strokes=g.strokes.map(stroke=>stroke.map(p=>({x:x+(p.x*c-p.y*s)*options.size+Math.sin(p.x*7.3+p.y*5.1+seed)*options.size*.0015,y:line*options.size*1.35+(p.x*s+p.y*c)*options.size+Math.sin(seed*2.31)*options.size*.008})))
  if(strokes.length)placed.push({strokes,character});x+=g.advance*options.size
 }
 const points=placed.flatMap(g=>g.strokes.flat());if(!points.length)throw Error('没有可生成的文字笔画。')
 const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y))
 const fit=Math.min(1,board.width*.82/Math.max(1,maxX-minX),board.height*.75/Math.max(1,maxY-minY)),cx=(minX+maxX)/2,cy=(minY+maxY)/2
 const layers:StitchedLine[]=[]
 for(const g of placed){
  let batch:Point[][]=[],nodes=0
  const flush=()=>{if(!batch.length)return;const normalized=normalizePath(batch.map(strokePath).join(' '),new DOMMatrix(),false)
   layers.push({id:newId(),type:'stitch-line',name:'绣字 '+g.character,geometry:{path:normalized.path},transform:{x:normalized.x+board.width/2,y:normalized.y+board.height/2,scale:1/normalized.ratio,angle:0,flipX:false,flipY:false},stitch:{kind:'running',color:options.color,width:1.8,length:5,gap:0},embroidery:{lettering:'single-line'}});batch=[];nodes=0
  }
  for(const stroke of g.strokes){const points=stroke.map(p=>({x:(p.x-cx)*fit,y:(p.y-cy)*fit}));if(nodes+points.length>LIMITS.pathSegments-4||batch.length===LIMITS.contours)flush();batch.push(points);nodes+=points.length}
  flush()
 }
 const groups:LayerGroup[]=[]
 if(layers.length>1){const id=newId();groups.push({id,name:'绣字 '+text.replaceAll('\n',' ').slice(0,24)});for(const layer of layers)layer.groupId=id}
 return {motifs:[],layers,groups}
}
