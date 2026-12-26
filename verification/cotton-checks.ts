import {sampledContour} from '../src/geometry/sampling'
import {measureContour,prepareLine,prepareMotif,normalizePath} from '../src/geometry/paths'
import {STITCH_KINDS,STITCH_DEFAULTS,defaultLineBrush,defaultArtboard,type Project} from '../src/editor/model'
import {lineNeedles,patchNeedles,previewNeedles,openNeedles} from '../src/geometry/stitches'
import {paintCotton} from '../src/render/thread'
import {builtinTiles,textiles} from '../src/assets/catalog'
import {drawProject} from '../src/render/draw'
import {handDrawnLine} from '../src/geometry/drawing'
import {readModel,loadProjectTiles} from '../src/io/project'
import {createTemplate,serializeTemplate,parseTemplate,instantiateTemplate} from '../src/io/template'
import {parseResource,resourceSvg,resourceFromSvg} from '../src/io/designer'
const checks:string[]=[]
const assert=(v:unknown,message:string)=>{if(!v)throw Error(message)}
async function run(){
 const fixtures=['M0 0 C15 -80 115 100 150 0','M0 0 Q40 -130 90 0 T180 0','M0 0 A80 20 35 1 1 120 35','M0 0 H110 V75 H0 Z','M0 0 L100 0 L1 1 Z','M0 0 C40 0 -40 0 0 0 L80 0','M0 0 L0 0 L60 20']
 let maxDeviation=0
 for(const d of fixtures){const c=measureContour(d),locate=sampledContour(c);assert(locate===sampledContour(c),'同一轮廓未复用查找表');for(let i=0;i<=100;i++){const at=c.length*i/100,a=c.path.getPointAtLength(at),b=locate(at);maxDeviation=Math.max(maxDeviation,Math.hypot(a.x-b.x,a.y-b.y))}}
 assert(maxDeviation<.08,'曲线查找误差过大 '+maxDeviation);checks.push('直线、三次/二次曲线、圆弧、闭合、尖角、退化片段；最大误差 <0.08逻辑像素')
 const edited=measureContour('M0 0 L60 0'),locate=sampledContour(edited);edited.path.setAttribute('d','M0 0 L0 60');assert(sampledContour(edited)!==locate&&sampledContour(edited)(30).y===30,'路径变化未失效缓存');checks.push('查找表缓存与路径失效')
 const dense=handDrawnLine(Array.from({length:600},(_,i)=>({x:i*.8,y:70*Math.sin(i*.023)+4*Math.sin(i*.5)})),defaultLineBrush)!,shape=prepareLine(dense.geometry)
 const prototype=SVGPathElement.prototype,native=prototype.getPointAtLength;let calls=0
 prototype.getPointAtLength=function(d){calls++;return native.call(this,d)}
 const times:Record<string,number>={}
 try{for(const kind of STITCH_KINDS){const start=performance.now();const n=openNeedles(shape.contours,{...defaultLineBrush,kind,...STITCH_DEFAULTS[kind]});times[kind]=performance.now()-start;assert(n.threads.every(t=>t.points.every(p=>Number.isFinite(p.x+p.y))),'针迹有无效坐标')}}finally{prototype.getPointAtLength=native}
 assert(calls===0,'针迹仍然重复调用原生逐点测量');checks.push('600点七针法派生，无逐点SVG测量')
 const motif={id:'hole',name:'孔洞星形',fillRule:'evenodd' as const,path:normalizePath('M0 -90 L25 -28 L95 -28 L40 12 L60 80 L0 40 L-60 80 L-40 12 L-95 -28 L-25 -28 Z M-10 -10 L10 -10 L10 10 L-10 10 Z',new DOMMatrix()).path}
 for(const kind of STITCH_KINDS){const n=patchNeedles(prepareMotif(motif),'evenodd',{...defaultLineBrush,kind,...STITCH_DEFAULTS[kind],inset:5});assert(n.threads.length>0&&n.threads.every(t=>t.points.every(p=>Number.isFinite(p.x+p.y))),'尖角或孔洞针法异常')}
 checks.push('凹部、尖角、闭合、孔洞及七针法')
 const project:Project={schemaVersion:7,artboard:{...defaultArtboard,width:640,height:360},motifs:[],textiles,layers:STITCH_KINDS.map((kind,i)=>({...structuredClone(dense),id:'line-'+kind,stitch:{...defaultLineBrush,kind,...STITCH_DEFAULTS[kind],width:1.2+(i%3)*.7},transform:{...dense.transform,x:320,y:30+i*47,scale:.3,angle:i%2?10:0,flipX:i%3===0}}))}
 const render=(p:Project,tiles=builtinTiles,scale=1)=>{const c=document.createElement('canvas');c.width=640*scale;c.height=360*scale;const ctx=c.getContext('2d',{willReadFrequently:true})!;ctx.scale(scale,scale);drawProject(ctx,p,tiles);return c.toDataURL()}
 const first=render(project),restored=readModel(JSON.parse(JSON.stringify(project))),tiles=await loadProjectTiles(restored)
 assert(render(restored,tiles)===first,'保存重开像素变化');checks.push('七针法、旋转、镜像及工程像素重开')
 const template=createTemplate(project,project.layers.map(l=>l.id),'棉线兼容','animals'),parsed=parseTemplate(serializeTemplate(template)),pack=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'cotton-compat',type:'pattern',name:'棉线兼容',categoryId:'animals',tags:[],thumbnail:first,template:parsed}))
 const instance=await instantiateTemplate(parsed,{...project,layers:[],groups:[]});assert(instance.layers.length===7,'模板实例丢失图层');assert(resourceFromSvg(resourceSvg(pack))?.template.project.layers.length===7,'素材SVG恢复丢失针法');checks.push('模板、资源包、独立实例及SVG元数据恢复')
 const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=400;const ctx=canvas.getContext('2d',{willReadFrequently:true})!,t={...defaultLineBrush,width:4,color:'#eadbbd'},needles=lineNeedles(shape,t)
 const paint=()=>{ctx.clearRect(0,0,1000,400);ctx.save();ctx.translate(500,200);paintCotton(ctx,needles,t);ctx.restore();return canvas.toDataURL()}
 const make=document.createElement.bind(document);let allocations=0
 document.createElement=((tag:string,options?:ElementCreationOptions)=>{if(tag==='canvas')allocations++;return make(tag,options)}) as typeof document.createElement
 try{const turn=()=>{for(let i=0;i<8;i++){ctx.save();ctx.translate(500,200);ctx.rotate(i*Math.PI/4);paintCotton(ctx,needles,t);ctx.restore()}};turn();const warmed=allocations;turn();assert(allocations===warmed,'8个方向的同源图形反复淘汰材质缓存')}finally{document.createElement=make as typeof document.createElement}
 checks.push('八种旋转方向复用缓存，无循环淘汰')
 const original=paint();for(let i=0;i<105;i++){ctx.save();ctx.translate(500,200);paintCotton(ctx,needles,{...t,color:'#'+(0x112233+i*337).toString(16).padStart(6,'0')});ctx.restore()};assert(paint()===original,'缓存淘汰后随机变化');checks.push('缓存淘汰、重绘后针脚与纤维稳定')
 for(const color of ['#000000','#ffffff','#a4503c'])for(const width of [.5,1.8,6])for(const scale of [1,1.25,2,3]){ctx.save();ctx.scale(scale,scale);ctx.translate(180,80);paintCotton(ctx,lineNeedles(shape,{...t,color,width}),{...t,color,width});ctx.restore()};assert(render(project,builtinTiles,3).startsWith('data:image/png'),'高清导出失败');checks.push('黑/白/彩色、粗细极值、1/1.25/2/3倍模拟、高清输出')
 const raw=Array.from({length:600},(_,i)=>({x:i*.8,y:70*Math.sin(i*.023)})),preview:number[]=[]
 for(let i=0;i<24;i++){const start=performance.now();paintCotton(ctx,previewNeedles(raw,t),t,true);ctx.getImageData(0,0,1,1);preview.push(performance.now()-start)}preview.sort((a,b)=>a-b);checks.push('600点轻量实时预览')
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks,maxDeviation,nativePointQueries:calls,geometry600Ms:times,previewMedianMs:preview[12],previewP95Ms:preview[22],schema:7,template:2,resource:1},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.body.dataset.result='failed';document.getElementById('result')!.textContent=String(e);throw e})
