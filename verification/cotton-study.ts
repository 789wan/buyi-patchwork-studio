import {builtinTiles,textiles,motifs} from '../src/assets/catalog'
import {defaultArtboard,defaultLineBrush,STITCH_KINDS,STITCH_DEFAULTS,type Project,type StitchedLine} from '../src/editor/model'
import {geometricOutline,geometricPatch} from '../src/geometry/shapes'
import {normalizePath,prepareLine,prepareMotif} from '../src/geometry/paths'
import {drawProject,paintNeedles} from '../src/render/draw'
import {drawProject as drawBefore} from './cotton-before-draw'
import {lineNeedles,openNeedles,patchNeedles} from '../src/geometry/stitches'
import {openNeedles as oldOpen,patchNeedles as oldPatch} from './cotton-before-stitches'
import {readModel,loadProjectTiles} from '../src/io/project'
import {handDrawnLine} from '../src/geometry/drawing'
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
const rectangle=(id:string,x:number,y:number,w:number,h:number,textile:string,kind:typeof STITCH_KINDS[number])=>{const p=geometricPatch(geometricOutline('rectangle',{x,y},{x:x+w,y:y+h},false,20)!,textile);p.patch.id=id;p.patch.stitch={...p.patch.stitch,kind,width:2.4,length:15,gap:5,inset:10,color:'#e9d9b6'};return p}
const blocks=[rectangle('brown',0,270,600,290,'coral','running'),rectangle('ochre',560,0,280,220,'gold','running'),rectangle('blue',405,160,435,400,'blue','overcast'),rectangle('green',235,35,335,400,'olive','running'),rectangle('cream',0,0,275,290,'linen','blanket')]
const curve:StitchedLine={id:'curve',name:'弧形平针',type:'stitch-line',transform:{x:450,y:300,scale:1,angle:0,flipX:false,flipY:false},geometry:{path:normalizePath('M -240 -205 C -100 -155 5 -95 5 5 S -65 155 -150 205',new DOMMatrix(),false).path},stitch:{...defaultLineBrush,color:'#eadabd',width:2.7,length:16,gap:6}}
const project:Project={schemaVersion:7,artboard:{...defaultArtboard,width:840,height:560},motifs:[...motifs,...blocks.map(p=>p.motif)],textiles,layers:[...blocks.map(p=>p.patch),curve]}
function render(p:Project,draw=drawProject,scale=1){const c=document.createElement('canvas');c.width=p.artboard.width*scale;c.height=p.artboard.height*scale;const ctx=c.getContext('2d',{willReadFrequently:true})!;ctx.scale(scale,scale);draw(ctx,p,builtinTiles);return c}
function link(parent:string,label:string,data:string){const a=document.createElement('a');a.href=data;a.textContent=label;document.getElementById(parent)!.append(a)}
function detail(draw=drawProject){const c=document.createElement('canvas');c.width=1440;c.height=800;const ctx=c.getContext('2d',{willReadFrequently:true})!;ctx.scale(4,4);ctx.translate(-245,-32);draw(ctx,project,builtinTiles);return c}
const compare=(arr:number[])=>{arr.sort((a,b)=>a-b);return {medianMs:arr[Math.floor(arr.length/2)],p95Ms:arr[Math.min(arr.length-1,Math.ceil(arr.length*.95)-1)]}}
function comparison(){
 const c=document.createElement('canvas');c.width=1040;c.height=700;const ctx=c.getContext('2d',{willReadFrequently:true})!;ctx.fillStyle='#f2eee5';ctx.fillRect(0,0,1040,700);ctx.fillStyle='#51483e';ctx.font='bold 20px system-ui';ctx.fillText('同图案 · 同线色 · 同粗细',20,32)
 for(const [i,draw]of [drawBefore,drawProject].entries()){
  const x=20+i*510;ctx.fillText(i?'本次优化':'修改前',x,66)
  ctx.save();ctx.beginPath();ctx.rect(x,82,490,327);ctx.clip();ctx.translate(x,82);ctx.scale(490/840,490/840);draw(ctx,project,builtinTiles);ctx.restore()
  ctx.font='14px system-ui';ctx.fillText('相同区域放大',x,438);ctx.font='bold 20px system-ui'
  ctx.save();ctx.beginPath();ctx.rect(x,450,490,230);ctx.clip();ctx.translate(x,450);ctx.scale(1.85,1.85);ctx.translate(-270,-38);draw(ctx,project,builtinTiles);ctx.restore()
 }
 return c
}
async function run(){
 const before=render(project,drawBefore),after=render(project);document.getElementById('before')!.append(before);document.getElementById('after')!.append(after);link('before','before.png',before.toDataURL());link('after','after.png',after.toDataURL());link('before','before-3x.png',render(project,drawBefore,3).toDataURL());link('after','after-3x.png',render(project,drawProject,3).toDataURL());link('before','detail-before.png',detail(drawBefore).toDataURL());link('after','detail-after.png',detail().toDataURL());link('after','project.json','data:application/json,'+encodeURIComponent(JSON.stringify(project)))
 link('after','comparison.png',comparison().toDataURL())
 const gallery=document.createElement('canvas');gallery.width=840;gallery.height=560;const gc=gallery.getContext('2d',{willReadFrequently:true})!;drawProject(gc,{...project,layers:[]},builtinTiles)
 const g=prepareLine({path:normalizePath('M -170 0 C -95 -44 -50 45 40 0 S 120 -30 170 0',new DOMMatrix(),false).path})
 for(const [i,kind]of STITCH_KINDS.entries())for(const[j,width]of [.7,2.4,5].entries()){gc.save();gc.translate(210+j*245,40+i*78);gc.scale(.62,.62);const t={...defaultLineBrush,...STITCH_DEFAULTS[kind],kind,width,color:j===0?'#141414':j===1?'#9d4c46':'#e4d6b3'};paintNeedles(gc,lineNeedles(g,t),t);gc.restore()}
 document.getElementById('gallery')!.append(gallery);link('gallery','seven-stitches.png',gallery.toDataURL())
 await new Promise(r=>setTimeout(r,0))
 const raw=Array.from({length:20},(_,i)=>({x:i*.8,y:70*Math.sin(i*.023)+4*Math.sin(i*.5)})),dense=handDrawnLine(raw,defaultLineBrush)!,shape=prepareLine(dense.geometry)
 const geometry:Record<string,unknown>={}
 for(const kind of ['running','chain','blanket'] as const){const t={...defaultLineBrush,kind,...STITCH_DEFAULTS[kind]},native:number[]=[],next:number[]=[];for(let i=0;i<7;i++){let start=performance.now();oldOpen(shape.contours,t);native.push(performance.now()-start);start=performance.now();openNeedles(shape.contours,t);next.push(performance.now()-start)}geometry[kind]={before:compare(native),after:compare(next)};await new Promise(r=>setTimeout(r,0))}
 const closed=prepareMotif(blocks[3].motif),t=blocks[3].patch.stitch;let start=performance.now();oldPatch(closed,'nonzero',t);const closedBefore=performance.now()-start;start=performance.now();patchNeedles(closed,'nonzero',t);const closedAfter=performance.now()-start
 const roundtrip=readModel(JSON.parse(JSON.stringify(project)));await loadProjectTiles(roundtrip);assert(render(roundtrip).toDataURL()===after.toDataURL(),'保存重开像素变化')
 const large=handDrawnLine(Array.from({length:600},(_,i)=>({x:i*.8,y:70*Math.sin(i*.023)+4*Math.sin(i*.5)})),defaultLineBrush)!,largeShape=prepareLine(large.geometry),largeTimes:Record<string,number>={};for(const kind of STITCH_KINDS){const start=performance.now();openNeedles(largeShape.contours,{...defaultLineBrush,kind,...STITCH_DEFAULTS[kind]});largeTimes[kind]=performance.now()-start}
 const complex:Project={...project,artboard:{...project.artboard,width:720,height:960},layers:Array.from({length:24},(_,i)=>({...structuredClone(blocks[3].patch),id:'complex-'+i,transform:{x:120+i%3*240,y:76+Math.floor(i/3)*115,scale:.42,angle:i%2?14:-9,flipX:i%3===0,flipY:false},stitch:{...blocks[3].patch.stitch,kind:STITCH_KINDS[i%7],...STITCH_DEFAULTS[STITCH_KINDS[i%7]],width:2.4}}))}
 const benchmark=(draw:typeof drawProject)=>{const c=document.createElement('canvas');c.width=720;c.height=960;const ctx=c.getContext('2d',{willReadFrequently:true})!;const once=()=>{ctx.clearRect(0,0,720,960);draw(ctx,complex,builtinTiles);ctx.getImageData(0,0,1,1)};let start=performance.now();once();const firstMs=performance.now()-start;for(let i=0;i<4;i++)once();const times:number[]=[];for(let i=0;i<16;i++){start=performance.now();once();times.push(performance.now()-start)}return {firstMs,...compare(times)}}
 const redraw={before:benchmark(drawBefore),after:benchmark(drawProject)}
 const stats={passed:true,redraw,layers:24,geometryFixturePoints:20,geometrySamples:7,large600:largeTimes,geometry,closed:{beforeMs:closedBefore,afterMs:closedAfter},roundtrip:true,primary:[840,560],hires:[2520,1680]};document.getElementById('result')!.textContent=JSON.stringify(stats,null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.body.dataset.result='failed';document.getElementById('result')!.textContent=String(e);throw e})
