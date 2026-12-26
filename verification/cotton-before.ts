import type { LineStitchSettings } from '../src/editor/model'
import type { NeedlePaths } from '../src/geometry/stitches'

type Point = {x:number;y:number}
interface Surface { body:Path2D; core:Path2D; light:Path2D; dark:Path2D; bands:Path2D; fuzz:Path2D; sinks:Path2D; bounds:{x:number;y:number;width:number;height:number}; width:number }
interface Tile { canvas:HTMLCanvasElement; x:number; y:number; width:number; height:number; pixels:number; owner:Map<string,Tile>; key:string }
const surfaces=new WeakMap<NeedlePaths,Surface>()
const variants=new WeakMap<NeedlePaths,Map<string,Tile>>()
const recent=new Map<Tile,boolean>()
let pixels=0
const PIXEL_BUDGET=16_000_000, TILE_BUDGET=1_600_000
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
const vertex=(path:Path2D,p:Point,i:number)=>i?path.lineTo(p.x,p.y):path.moveTo(p.x,p.y)

function surface(needles:NeedlePaths):Surface {
 const old=surfaces.get(needles);if(old)return old
 const body=new Path2D(),core=new Path2D(),light=new Path2D(),dark=new Path2D(),bands=new Path2D(),fuzz=new Path2D(),sinks=new Path2D()
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,maxWidth=0
 for(const strand of needles.threads){
  const input=strand.points,w=strand.width,phase=strand.phase*Math.PI*2
  if(input.length<2)continue
  const samples:Point[]=[input[0]],distances=[0]
  let total=0
  for(let i=1;i<input.length;i++){
   const a=input[i-1],b=input[i],length=Math.hypot(b.x-a.x,b.y-a.y)
   if(length<.0001)continue
   const count=Math.max(1,Math.ceil(length/1.25))
   for(let k=1;k<=count;k++){samples.push({x:lerp(a.x,b.x,k/count),y:lerp(a.y,b.y,k/count)});distances.push(total+length*k/count)}
   total+=length
  }
  if(total<.001)continue
  const left:Point[]=[],right:Point[]=[],taper=Math.min(total*.24,Math.max(.7,w*.85)),pitch=Math.max(4,w*3.1)
  let nextBand=Math.max(2.4,w*1.45)*(.22+strand.phase*.7)
  maxWidth=Math.max(maxWidth,w)
  for(let i=0;i<samples.length;i++){
   const p=samples[i],before=samples[Math.max(0,i-1)],after=samples[Math.min(samples.length-1,i+1)],d=distances[i]
   const length=Math.hypot(after.x-before.x,after.y-before.y)||1,nx=-(after.y-before.y)/length,ny=(after.x-before.x)/length
   const end=Math.min(strand.enter?smooth(d/taper):1,strand.exit?smooth((total-d)/taper):1)
   const envelope=.37+.63*end
   const belly=Math.sin(Math.PI*d/total)*Math.sin(phase+1.2)*w*.052
   const radius=w*.5*envelope*(1+.035*Math.sin(d*1.7+phase))
   const center={x:p.x+nx*belly,y:p.y+ny*belly}
   left.push({x:center.x+nx*radius,y:center.y+ny*radius});right.push({x:center.x-nx*radius,y:center.y-ny*radius})
   vertex(core,center,i)
   if(i>0&&w>=.8){
    const prior=distances[i-1],step=d-prior,tx=ny,ty=-nx
    while(nextBand<=d){
     const ratio=step>0?(nextBand-prior)/step:0,bp=samples[i-1],cx=lerp(bp.x,p.x,ratio)+nx*belly,cy=lerp(bp.y,p.y,ratio)+ny*belly
     const t=smooth(Math.min(nextBand,total-nextBand)/taper),span=w*.39*t,slant=w*.22*t
     bands.moveTo(cx-nx*span-tx*slant,cy-ny*span-ty*slant)
     bands.bezierCurveTo(cx-nx*span*.22-tx*slant*.8,cy-ny*span*.22-ty*slant*.8,cx+nx*span*.22+tx*slant*.3,cy+ny*span*.22+ty*slant*.3,cx+nx*span+tx*slant,cy+ny*span+ty*slant)
     nextBand+=Math.max(2.4,w*1.45)*(1+.055*Math.sin(nextBand+phase))
    }
   }
   const wave=Math.sin(d/pitch*Math.PI*2+phase)*w*.13*end
   vertex(light,{x:center.x+nx*(wave+w*.11*end),y:center.y+ny*(wave+w*.11*end)},i)
   vertex(dark,{x:center.x+nx*(-wave-w*.12*end),y:center.y+ny*(-wave-w*.12*end)},i)
   if(w>=1.2&&i%7===3&&end>.95){
    const side=Math.sin(phase+i*1.31)>0?1:-1,tx=-ny,ty=nx
    const x=center.x+nx*radius*.78*side,y=center.y+ny*radius*.78*side
    fuzz.moveTo(x,y);fuzz.quadraticCurveTo(x+nx*w*.19*side+tx*w*.18,y+ny*w*.19*side+ty*w*.18,x+nx*w*.22*side+tx*w*.43,y+ny*w*.22*side+ty*w*.43)
   }
   minX=Math.min(minX,center.x-w);minY=Math.min(minY,center.y-w);maxX=Math.max(maxX,center.x+w);maxY=Math.max(maxY,center.y+w)
   if((i===0&&strand.enter)||(i===samples.length-1&&strand.exit)){
    const angle=Math.atan2(after.y-before.y,after.x-before.x)
    sinks.moveTo(center.x,center.y);sinks.ellipse(center.x,center.y,w*.20,w*.15,angle,0,Math.PI*2)
   }
  }
  left.forEach((p,i)=>vertex(body,p,i));for(let i=right.length-1;i>=0;i--)body.lineTo(right[i].x,right[i].y);body.closePath()
 }
 const empty=!Number.isFinite(minX),pad=1
 const result={body,core,light,dark,bands,fuzz,sinks,width:maxWidth,bounds:empty?{x:0,y:0,width:0,height:0}:{x:minX-pad,y:minY-pad,width:maxX-minX+pad*2,height:maxY-minY+pad*2}}
 surfaces.set(needles,result);return result
}
function tone(color:string,mix:number,alpha:number){
 const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
 return 'rgba('+rgb.map(c=>Math.round(mix<0?c*(1+mix):c+(255-c)*mix)).join(',')+','+alpha+')'
}
function paint(context:CanvasRenderingContext2D,s:Surface,color:string,dx:number,dy:number,detail:number){
 const w=s.width
 context.save();context.lineCap='round';context.lineJoin='round'
 context.save();context.translate(dx*w*.15,dy*w*.15);context.fillStyle=tone(color,-.72,.18);context.fill(s.body);context.restore()
 context.fillStyle=tone(color,-.8,.12);context.fill(s.sinks)
 context.fillStyle=color;context.fill(s.body)
 context.save();context.clip(s.body)
 // Broad, low-contrast shading lies within the yarn; no bright outline stroke.
 context.save();context.translate(dx*w*.17,dy*w*.17);context.lineWidth=w*.81;context.strokeStyle=tone(color,-.45,.19);context.stroke(s.core);context.restore()
 context.save();context.translate(-dx*w*.13,-dy*w*.13);context.lineWidth=w*.43;context.strokeStyle=tone(color,.32,.30);context.stroke(s.core);context.restore()
 if(detail>=1){
  context.lineWidth=w*.10;context.strokeStyle=tone(color,-.62,.38);context.stroke(s.bands)
  context.lineWidth=w*.11;context.strokeStyle=tone(color,-.58,.22);context.stroke(s.dark)
  context.lineWidth=w*.095;context.strokeStyle=tone(color,.40,.31);context.stroke(s.light)
 }
 context.fillStyle=tone(color,-.7,.12);context.fill(s.sinks);context.restore()
 if(detail>=2){context.lineWidth=w*.085;context.strokeStyle=tone(color,.12,.19);context.stroke(s.fuzz)}
 context.restore()
}
function discard(tile:Tile){recent.delete(tile);tile.owner.delete(tile.key);pixels-=tile.pixels;tile.canvas.width=tile.canvas.height=1}
function touch(tile:Tile){recent.delete(tile);recent.set(tile,true)}

export function paintCotton(context:CanvasRenderingContext2D,needles:NeedlePaths,thread:LineStitchSettings,preview=false){
 const matrix=context.getTransform(),scale=Math.hypot(matrix.a,matrix.b)
 if(!(scale>0)||!needles.threads.length)return
 const w=needles.threads[0].width,a=matrix.a/scale,b=matrix.b/scale,c=matrix.c/scale,d=matrix.d/scale,det=a*d-b*c
 if(Math.abs(det)<1e-10)return
 const dx=(d*.52-c*.85)/det,dy=(-b*.52+a*.85)/det
 if(preview){
  context.save();context.lineCap='round';context.lineJoin='round';context.lineWidth=w
  context.save();context.translate(dx*w*.12,dy*w*.12);context.strokeStyle=tone(thread.color,-.7,.17);context.stroke(needles.stitches);context.restore()
  context.strokeStyle=thread.color;context.stroke(needles.stitches)
  context.lineWidth=w*.32;context.strokeStyle=tone(thread.color,.22,.22);context.stroke(needles.stitches);context.restore();return
 }
 const s=surface(needles);if(!s.bounds.width)return
 const detail=w*scale<1.25?0:w*scale<2.5?1:2
 const resolution=Math.ceil(scale*8)/8
 const x=Math.floor(s.bounds.x*resolution)/resolution,y=Math.floor(s.bounds.y*resolution)/resolution
 const width=Math.ceil((s.bounds.x+s.bounds.width-x)*resolution),height=Math.ceil((s.bounds.y+s.bounds.height-y)*resolution)
 if(resolution>4||width>3072||height>3072||width*height>TILE_BUDGET){paint(context,s,thread.color,dx,dy,detail);return}
 let owner=variants.get(needles);if(!owner){owner=new Map();variants.set(needles,owner)}
 const key=thread.color+'/'+resolution+'/'+dx.toFixed(5)+'/'+dy.toFixed(5)+'/'+detail
 let tile=owner.get(key)
 if(!tile){
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,width);canvas.height=Math.max(1,height)
  const ctx=canvas.getContext('2d')!;ctx.scale(resolution,resolution);ctx.translate(-x,-y);paint(ctx,s,thread.color,dx,dy,detail)
  tile={canvas,x,y,width:canvas.width/resolution,height:canvas.height/resolution,pixels:canvas.width*canvas.height,owner,key}
  if(owner.size>=3){const first=owner.values().next().value as Tile;discard(first)}
  owner.set(key,tile);pixels+=tile.pixels;touch(tile)
  while(pixels>PIXEL_BUDGET||recent.size>96){const first=recent.keys().next().value!;discard(first)}
 }else touch(tile)
 context.drawImage(tile.canvas,tile.x,tile.y,tile.width,tile.height)
}
