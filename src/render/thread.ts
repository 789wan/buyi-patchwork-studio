import type { LineStitchSettings } from '../editor/model'
import type { NeedlePaths } from '../geometry/stitches'

type Point = {x:number;y:number}
interface Strand { path:Path2D; x:number; y:number; nx:number; ny:number; width:number }
interface Surface { strands:Strand[]; grainLight:Path2D; grainDark:Path2D; body:Path2D; core:Path2D; light:Path2D; dark:Path2D; fuzz:Path2D; sinks:Path2D; bounds:{x:number;y:number;width:number;height:number}; width:number }
interface Tile { canvas:HTMLCanvasElement; x:number; y:number; width:number; height:number; pixels:number; owner:Map<string,Tile>; key:string }
const surfaces=new WeakMap<NeedlePaths,{simple?:Surface;full?:Surface}>()
const variants=new WeakMap<NeedlePaths,Map<string,Tile>>()
const recent=new Map<Tile,boolean>()
let pixels=0
const PIXEL_BUDGET=16_000_000, TILE_BUDGET=1_600_000
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
const vertex=(path:Path2D,p:Point,i:number)=>i?path.lineTo(p.x,p.y):path.moveTo(p.x,p.y)

function surface(needles:NeedlePaths,detail:number):Surface {
 const variant=detail?'full':'simple',entry=surfaces.get(needles)??{},old=entry[variant];if(old)return old
 const strands:Strand[]=[]
 const grainLight=new Path2D(),grainDark=new Path2D()
 const body=new Path2D(),core=new Path2D(),light=new Path2D(),dark=new Path2D(),fuzz=new Path2D(),sinks=new Path2D()
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,maxWidth=0
 for(const strand of needles.threads){
  const input=strand.points,w=strand.width,phase=strand.phase*Math.PI*2
  if(input.length<2)continue
  const samples:Point[]=[input[0]],distances=[0]
  let total=0
  for(let i=1;i<input.length;i++){
   const a=input[i-1],b=input[i],length=Math.hypot(b.x-a.x,b.y-a.y)
   if(length<.0001)continue
   const count=Math.max(1,Math.ceil(length/(detail?Math.max(.25,Math.min(.8,w*.32)):1.25)))
   for(let k=1;k<=count;k++){samples.push({x:lerp(a.x,b.x,k/count),y:lerp(a.y,b.y,k/count)});distances.push(total+length*k/count)}
   total+=length
  }
  if(total<.001)continue
  const left:Point[]=[],right:Point[]=[],taper=Math.min(total*.24,Math.max(.7,w*.85)),pitch=Math.max(3,w*2.6)
  const lightPlies=Array.from({length:3},()=>new Path2D()),darkPlies=Array.from({length:3},()=>new Path2D())
  maxWidth=Math.max(maxWidth,w)
  for(let i=0;i<samples.length;i++){
   const p=samples[i],before=samples[Math.max(0,i-1)],after=samples[Math.min(samples.length-1,i+1)],d=distances[i]
   const length=Math.hypot(after.x-before.x,after.y-before.y)||1,nx=-(after.y-before.y)/length,ny=(after.x-before.x)/length
   const end=Math.min(strand.enter?smooth(d/taper):1,strand.exit?smooth((total-d)/taper):1)
   const envelope=.28+.72*end
   const belly=Math.sin(Math.PI*d/total)*Math.sin(phase+1.2)*w*.052
   const radius=w*.5*envelope*(1+.035*Math.sin(d*1.7+phase))
   const center={x:p.x+nx*belly,y:p.y+ny*belly}
   left.push({x:center.x+nx*radius,y:center.y+ny*radius});right.push({x:center.x-nx*radius,y:center.y-ny*radius})
   vertex(core,center,i)
   // Only the front half of each twisted ply is visible; never draw a cross-hatched mesh.
   for(let ply=0;detail&&ply<3;ply++){
    const theta=d/pitch*Math.PI*2+phase+ply*Math.PI*2/3
    if(Math.cos(theta)<0)continue
    const wave=Math.sin(theta)*w*.30*end
    const previousTheta=(distances[Math.max(0,i-1)]/pitch)*Math.PI*2+phase+ply*Math.PI*2/3
    const begin=i===0||Math.cos(previousTheta)<0
    const x=center.x+nx*wave,y=center.y+ny*wave,shine=lightPlies[ply],shade=darkPlies[ply]
    if(begin){shine.moveTo(x+nx*w*.035,y+ny*w*.035);shade.moveTo(x-nx*w*.035,y-ny*w*.035)}
    else{shine.lineTo(x+nx*w*.035,y+ny*w*.035);shade.lineTo(x-nx*w*.035,y-ny*w*.035)}
   }
   if(detail&&w>=1.2&&i%7===3&&end>.95){
    const side=Math.sin(phase+i*1.31)>0?1:-1,tx=-ny,ty=nx
    const x=center.x+nx*radius*.78*side,y=center.y+ny*radius*.78*side
    fuzz.moveTo(x,y);fuzz.quadraticCurveTo(x+nx*w*.19*side+tx*w*.18,y+ny*w*.19*side+ty*w*.18,x+nx*w*.22*side+tx*w*.43,y+ny*w*.22*side+ty*w*.43)
   }
   if(detail&&i>0&&end>.15){
    const hash=(Math.imul(i+Math.round(strand.phase*65535),1597334677)^Math.imul(i+17,3812015801))>>>0
    const across=((hash&1023)/1023*2-1)*radius*.83,along=w*(.14+((hash>>>10)&255)/255*.23),grain=(hash&2048)?grainLight:grainDark
    const x=center.x+nx*across,y=center.y+ny*across
    grain.moveTo(x+ny*along*.5,y-nx*along*.5);grain.lineTo(x-ny*along*.5,y+nx*along*.5)
   }
   minX=Math.min(minX,center.x-w*1.5);minY=Math.min(minY,center.y-w*1.5);maxX=Math.max(maxX,center.x+w*1.5);maxY=Math.max(maxY,center.y+w*1.5)
   if((i===0&&strand.enter)||(i===samples.length-1&&strand.exit)){
    const angle=Math.atan2(after.y-before.y,after.x-before.x)
    sinks.moveTo(center.x,center.y);sinks.ellipse(center.x,center.y,w*.29,w*.20,angle,0,Math.PI*2)
   }
  }
  for(let ply=0;ply<3;ply++){light.addPath(lightPlies[ply]);dark.addPath(darkPlies[ply])}
  const outline=[...left,...right.reverse()]
  const first=outline[0],last=outline[outline.length-1]
  const ribbon=new Path2D();ribbon.moveTo((first.x+last.x)/2,(first.y+last.y)/2)
  for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length];ribbon.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2)}
  ribbon.closePath();body.addPath(ribbon)
  const start=samples[0],finish=samples[samples.length-1],span=Math.hypot(finish.x-start.x,finish.y-start.y)
  if(detail&&span/total>.99){const middle=samples[Math.floor(samples.length/2)];strands.push({path:ribbon,x:middle.x,y:middle.y,nx:-(finish.y-start.y)/span,ny:(finish.x-start.x)/span,width:w})}
 }
 const empty=!Number.isFinite(minX),pad=1
 const result={strands,grainLight,grainDark,body,core,light,dark,fuzz,sinks,width:maxWidth,bounds:empty?{x:0,y:0,width:0,height:0}:{x:minX-pad,y:minY-pad,width:maxX-minX+pad*2,height:maxY-minY+pad*2}}
 entry[variant]=result;surfaces.set(needles,entry);return result
}
function tone(color:string,mix:number,alpha:number){
 const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
 return 'rgba('+rgb.map(c=>Math.round(mix<0?c*(1+mix):c+(255-c)*mix)).join(',')+','+alpha+')'
}
function paint(context:CanvasRenderingContext2D,s:Surface,color:string,dx:number,dy:number,detail:number){
 const w=s.width
 context.save();context.lineCap='round';context.lineJoin='round'
 // A tight soft shadow and the narrow contact core seat the yarn on the cloth.
 context.save();context.translate(dx*w*.24,dy*w*.24);context.shadowOffsetX=0;context.shadowOffsetY=0;context.shadowColor=detail?'rgba(43,32,24,.28)':'transparent';context.shadowBlur=w*.28*Math.hypot(context.getTransform().a,context.getTransform().b);context.fillStyle='rgba(43,32,24,.13)';context.fill(s.body);context.restore()
 context.save();context.translate(dx*w*.09,dy*w*.09);context.fillStyle='rgba(43,32,24,.23)';context.fill(s.body);context.restore()
 context.fillStyle=tone(color,-.75,.20);context.fill(s.sinks)
 context.fillStyle=tone(color,-.20,1);context.fill(s.body)
 context.save();context.clip(s.body)
 // Broad nested bands form a matte round section. Their screen-space light offset
 // automatically changes the illuminated side around curves, with a bounded draw count.
 const section=detail?[[.92,.025,-.20],[.73,.065,-.055],[.48,.105,.08],[.22,.13,.15]]:[[.86,.04,-.13],[.45,.12,.09]]
 for(const [width,shift,mix]of section){
  context.save();context.translate(-dx*w*shift,-dy*w*shift);context.lineWidth=w*width;context.strokeStyle=tone(color,mix,1);context.stroke(s.core);context.restore()
 }
 if(detail>=1){
  for(const strand of s.strands){
   const {x,y,nx,ny,width}=strand,half=width*.56,crest=.5-.13*(nx*dx+ny*dy)
   const gradient=context.createLinearGradient(x-nx*half,y-ny*half,x+nx*half,y+ny*half)
   gradient.addColorStop(0,tone(color,-.43,1));gradient.addColorStop(Math.max(.05,crest-.27),tone(color,-.07,1))
   gradient.addColorStop(crest,tone(color,.16,1));gradient.addColorStop(Math.min(.95,crest+.27),tone(color,-.07,1));gradient.addColorStop(1,tone(color,-.43,1))
   context.fillStyle=gradient;context.fill(strand.path)
  }
  context.lineWidth=w*.13;context.strokeStyle=tone(color,-.64,.24);context.stroke(s.dark)
  context.lineWidth=w*.12;context.strokeStyle=tone(color,.30,.27);context.stroke(s.light)
  context.lineWidth=w*.055;context.strokeStyle=tone(color,-.72,.15);context.stroke(s.grainDark)
  context.strokeStyle=tone(color,.40,.22);context.stroke(s.grainLight)
 }
 context.fillStyle=tone(color,-.74,.20);context.fill(s.sinks);context.restore()
 if(detail>=2){context.lineWidth=w*.075;context.strokeStyle=tone(color,.12,.16);context.stroke(s.fuzz)}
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
 const detail=w*scale<1.25?0:w*scale<2.5?1:2
 const s=surface(needles,detail);if(!s.bounds.width)return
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
  if(owner.size>=8){const first=owner.values().next().value as Tile;discard(first)}
  owner.set(key,tile);pixels+=tile.pixels;touch(tile)
  while(pixels>PIXEL_BUDGET||recent.size>96){const first=recent.keys().next().value!;discard(first)}
 }else touch(tile)
 context.drawImage(tile.canvas,tile.x,tile.y,tile.width,tile.height)
}
