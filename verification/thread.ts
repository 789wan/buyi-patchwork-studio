import { builtinTiles, textiles } from '../src/assets/catalog'
import { defaultArtboard, defaultLineBrush, makePatch, type Project, type StitchKind, type StitchedLine } from '../src/editor/model'
import { drawProject, paintNeedles } from '../src/render/draw'
import { lineNeedles } from '../src/geometry/stitches'
import { prepareLine, normalizePath } from '../src/geometry/paths'
import { readModel, loadProjectTiles } from '../src/io/project'
const kinds:StitchKind[]=['running','back','stem','chain','satin','overcast']
const motif={id:'thread-arc',name:'弧形布片',fillRule:'nonzero' as const,path:'M -170 10 C -182 -95 -100 -125 -35 -78 C 35 -152 160 -100 170 -2 C 190 95 85 116 15 80 C -76 133 -156 104 -170 10 Z'}
motif.path=normalizePath(motif.path,new DOMMatrix()).path
const board={...defaultArtboard,width:720,height:480}
const patch=makePatch(motif,'brick',270,245);patch.stitch={...patch.stitch,width:1.65,length:10,gap:6,inset:9}
patch.fabric.scale=.55
const line:StitchedLine={type:'stitch-line',id:'thread-line',name:'开放曲线',geometry:{path:'M -210 0 C -120 -80 -25 70 72 -4 S 173 -45 210 0'},transform:{x:360,y:95,scale:1,angle:0,flipX:false,flipY:false},stitch:{...defaultLineBrush,width:1.8,length:11,gap:5,color:'#773d45'}}
line.geometry.path=normalizePath(line.geometry.path,new DOMMatrix(),false).path
const light=makePatch(motif,'linen',570,320);light.transform.scale=.55;light.stitch={...light.stitch,color:'#6f514d',width:2.4,length:10,gap:5,inset:9};light.fabric.scale=.5
const project:Project={schemaVersion:7,artboard:board,motifs:[motif],textiles,layers:[patch,light,line]}
function render(p:Project,scale=1){const canvas=document.createElement('canvas');canvas.width=p.artboard.width*scale;canvas.height=p.artboard.height*scale;const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.scale(scale,scale);drawProject(ctx,p,builtinTiles);return canvas}
function show(id:string,canvas:HTMLCanvasElement,label:string){document.getElementById(id)!.append(canvas);const link=document.createElement('a');link.textContent=label;link.href=canvas.toDataURL();link.download=label+'.png';document.getElementById(id)!.append(link)}
async function run(){
 const file=document.createElement('a');file.textContent='验证工程 JSON';file.href='data:application/json,'+encodeURIComponent(JSON.stringify(project));document.getElementById('primary')!.append(file)
 show('primary',render(project),'预览 PNG');show('primary',render(project,3),'三倍 PNG')
 const gallery:Project={...project,artboard:{...board,height:900},layers:[]}
 kinds.forEach((kind,i)=>{const copy=structuredClone(patch);copy.id='kind-'+kind;copy.name=kind;copy.transform={...copy.transform,x:205,y:90+i*145,scale:.52};copy.stitch={...copy.stitch,kind,width:2.4,length:12,gap:kind==='satin'?0:4,color:i%2?'#f8e4ba':'#e4d4ae'};gallery.layers.push(copy);for(const [j,width]of [.6,1.65,3.8].entries()){gallery.layers.push({...structuredClone(line),id:kind+'-'+j,transform:{...line.transform,x:535,y:45+i*145+j*36,scale:.6},stitch:{...line.stitch,kind,width,length:12,gap:kind==='satin'?0:4,color:j===0?'#222222':j===1?'#8f4540':'#f8e4ba'}})}})
 show('gallery',render(gallery),'六针法 PNG')
 const complex:Project={...project,artboard:{...board,height:960},layers:Array.from({length:24},(_,i)=>{const copy=structuredClone(patch);copy.id='complex-'+i;copy.transform={...copy.transform,x:120+(i%3)*240,y:80+Math.floor(i/3)*112,scale:.53,angle:i%2?17:-12,flipX:i%3===0};copy.stitch={...copy.stitch,kind:kinds[i%6],width:1.8,length:12,gap:i%6===4?0:4};return copy})}
 const canvas=document.createElement('canvas');canvas.width=720;canvas.height=960;const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 const draw=()=>{ctx.clearRect(0,0,720,960);drawProject(ctx,complex,builtinTiles);ctx.getImageData(0,0,1,1)}
 const cold=performance.now();draw();const coldMs=performance.now()-cold
 for(let i=0;i<4;i++)draw()
 const times=[];for(let i=0;i<32;i++){const t=performance.now();draw();times.push(performance.now()-t)}times.sort((a,b)=>a-b)
 const restored=readModel(JSON.parse(JSON.stringify(project)));await loadProjectTiles(restored)
 const first=render(project).toDataURL(),again=render(restored).toDataURL();if(first!==again)throw Error('工程重开像素不一致')
 const open=prepareLine(line.geometry),needles=lineNeedles(open,line.stitch);const reuse=lineNeedles(open,line.stitch)===needles
 if(!reuse)throw Error('针迹几何缓存未复用')
 const preview=document.createElement('canvas');preview.width=720;preview.height=200;const pc=preview.getContext('2d')!;pc.translate(360,100);const live=[]
 for(let i=0;i<20;i++){const t=performance.now();paintNeedles(pc,needles,line.stitch);live.push(performance.now()-t)}
 document.getElementById('report')!.textContent=JSON.stringify({passed:true,stage:new URL(location.href).searchParams.get('stage'),dpr:devicePixelRatio,primary:[720,480],export:[2160,1440],complexLayers:24,oldKinds:kinds,coldMs,medianMs:times[16],p95Ms:times[30],roundtrip:true,geometryCacheReuse:reuse,paintMedian:live.sort((a,b)=>a-b)[10]},null,2)
 document.body.dataset.result='passed'
}
run().catch(error=>{document.getElementById('report')!.textContent=String(error);document.body.dataset.result='failed';throw error})
