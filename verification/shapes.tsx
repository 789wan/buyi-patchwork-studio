import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { DrawingOverlay } from '../src/canvas/DrawingOverlay'
import { DRAWING_SHAPES, geometricOutline, geometricPatch, geometricLine, type DrawingShape, type ShapeOutline } from '../src/geometry/shapes'
import { defaultArtboard, defaultLineBrush, STITCH_KINDS, type Project } from '../src/editor/model'
import { motifs, textiles, builtinTiles } from '../src/assets/catalog'
import { readModel } from '../src/io/project'
import { createTemplate, serializeTemplate, parseTemplate, instantiateTemplate, templatePreview } from '../src/io/template'
import { parseResource, resourceSvg, resourceFromSvg } from '../src/io/designer'
import { switchPresentation } from '../src/editor/presentation'
import { normalizePath } from '../src/geometry/paths'
import { layerRenderer, drawProject } from '../src/render/draw'
const assert=(v:unknown,message:string)=>{if(!v)throw Error(message)}
const stable=(v:unknown)=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)
async function run(){
 const all=DRAWING_SHAPES.filter(s=>s!=='freehand'&&s!=='line')
 for(const shape of all)for(const dx of [-200,200])for(const dy of [-120,120]){
  const outline=geometricOutline(shape,{x:300,y:300},{x:300+dx,y:300+dy})!
  const geometry=normalizePath(outline.path,new DOMMatrix())
  assert(outline.closed&&!/NaN|Infinity/.test(outline.path),'无效几何')
  if(shape==='circle'||shape==='square')assert(Math.abs(geometry.width-geometry.height)<.02,'等比例失效')
  if(shape==='rectangle'||shape==='ellipse')assert(Math.abs(geometry.width-200)<.02&&Math.abs(geometry.height-120)<.02,'自由宽高失效')
  assert(geometry.x<300===dx<0 && geometry.y<300===dy<0,'反向拖动位置失效')
 }
 for(const shape of ['ellipse','rectangle','roundedRect'] as const){const q=normalizePath(geometricOutline(shape,{x:0,y:0},{x:200,y:80},true)!.path,new DOMMatrix());assert(Math.abs(q.width-q.height)<.02,'Shift 比例失效')}
 assert(!geometricOutline('rectangle',{x:0,y:0},{x:2,y:3}),'微小误操作生成图形')
 assert(!geometricOutline('line',{x:0,y:0},{x:2,y:3}),'微小直线未过滤')
 assert(geometricOutline('roundedRect',{x:0,y:0},{x:100,y:60},false,0)!.path!==geometricOutline('roundedRect',{x:0,y:0},{x:100,y:60},false,50)!.path,'圆角设置无差异')
 const project:Project={schemaVersion:7,artboard:defaultArtboard,textiles,motifs:[...motifs],layers:[]}
 all.forEach((shape,i)=>{
  const item=geometricPatch(geometricOutline(shape,{x:60+(i%4)*160,y:60+Math.floor(i/4)*160},{x:180+(i%4)*160,y:160+Math.floor(i/4)*160})!,'brick')
  project.motifs.push(item.motif);project.layers.push(item.patch)
  const stitch={...defaultLineBrush,inset:0}
  project.layers.push({...structuredClone(item.patch),id:item.patch.id+'-thread',name:shape+'缝线',presentation:'thread',modeSettings:{thread:{fabric:{...item.patch.fabric},stitch}},transform:{...item.patch.transform,y:item.patch.transform.y+400}})
 })
 project.layers.push(geometricLine(geometricOutline('line',{x:40,y:850},{x:400,y:880})!,defaultLineBrush))
 const canvas=document.createElement('canvas');canvas.width=720;canvas.height=960;const ctx=canvas.getContext('2d')!
 const png=(p:Project)=>{ctx.clearRect(0,0,720,960);drawProject(ctx,p,builtinTiles);return canvas.toDataURL()}
 const before=png(project),restored=readModel(JSON.parse(JSON.stringify(project)))
 assert(stable(restored.layers)===stable(project.layers),'工程重开改变对象')
 assert(before===png(restored),'工程重开像素改变')
 const renderer=layerRenderer(project,builtinTiles)
 for(const layer of project.layers.filter(l=>l.presentation==='thread')){
  ctx.clearRect(0,0,720,960);ctx.save();ctx.translate(300,300);renderer(layer).draw(ctx);ctx.restore()
  assert(ctx.getImageData(300,300,1,1).data[3]===0,'缝线内部不透明')
  assert(ctx.getImageData(150,150,300,300).data.some((v,i)=>i%4===3&&v>0),'真实针迹未生成')
  for(const kind of STITCH_KINDS){const changed=structuredClone(layer);changed.modeSettings!.thread!.stitch.kind=kind;changed.transform.flipX=true;layerRenderer({...project,layers:[changed]},builtinTiles)(changed).draw(ctx)}
 }
 for(const mode of ['patchwork','applique','thread'] as const){const converted=project.layers.map(l=>switchPresentation(l,mode,textiles));readModel({...project,layers:converted});drawProject(ctx,{...project,layers:converted},builtinTiles)}
 const template=createTemplate(project,project.layers.map(l=>l.id),'几何图案');template.preview=templatePreview(template,builtinTiles)
 const parsed=parseTemplate(serializeTemplate(template));const added=await instantiateTemplate(parsed,{...project,layers:[]})
 assert(added.layers.length===17&&added.layers[0].id!==project.layers[0].id,'模板实例不独立')
 const resource=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'geometry',type:'element',name:'几何素材',categoryId:'basic',tags:[],thumbnail:template.preview,template}))
 assert(resourceFromSvg(resourceSvg(resource))!.template.project.layers.length===17,'素材 SVG 丢失对象')
 // Exercise pointer/keyboard handlers in an isolated overlay. Native pointer capture is covered by UI drags.
 const host=document.querySelector('#fixture') as HTMLElement;host.style.cssText='width:720px;height:960px'
 const view=createRoot(host);const results:ShapeOutline[]=[]
 for(const shape of ['rectangle','circle','heart','star','line'] as DrawingShape[]){
  flushSync(()=>view.render(<DrawingOverlay key={shape} artboard={defaultArtboard} shape={shape} rounding={20} thread={defaultLineBrush} onDraw={(_,g)=>g&&results.push(g)}/>))
  const svg=host.querySelector('svg')!;svg.style.cssText='width:720px;height:960px'
  svg.setPointerCapture=()=>{};svg.hasPointerCapture=()=>false
  const box=svg.getBoundingClientRect()
  const pointer=(type:string,x:number,y:number,shiftKey=false)=>svg.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,isPrimary:true,button:0,clientX:box.x+x,clientY:box.y+y,shiftKey}))
  const old=results.length
  pointer('pointerdown',200,220);pointer('pointermove',80,120,true)
  const preview=svg.querySelector('path')!.getAttribute('d')
  assert(!!preview&&results.length===old,'预览阶段提前创建对象')
  pointer('pointerup',80,120,true)
  assert(results.length===old+1&&results.at(-1)!.path===preview,'预览与最终路径不一致')
  pointer('lostpointercapture',80,120);assert(results.length===old+1,'重复生成对象')
  pointer('pointerdown',100,100);pointer('pointermove',260,220)
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));pointer('pointerup',260,220)
  assert(results.length===old+1&&!svg.querySelector('path')!.getAttribute('d'),'Esc 未取消')
  pointer('pointerdown',100,100);pointer('pointerup',101,101);assert(results.length===old+1,'单击误生成')
  pointer('pointerdown',100,100);pointer('pointermove',160,180);pointer('pointercancel',160,180);pointer('pointerup',160,180);assert(results.length===old+1,'取消事件未清理')
 }
 flushSync(()=>view.unmount())
 const gallery=document.createElement('img');gallery.src=before;gallery.width=360;document.body.append(gallery)
 document.body.dataset.result='passed';document.querySelector('#result')!.textContent='PASS: 8种闭合形状 × 4方向、等比例/Shift、圆角、预览一致、Esc/误触/取消/重复、透明真实针迹/六针法、三种表现形式、工程像素重开、模板及资源 SVG。'
}
run().catch(e=>{document.body.dataset.result='failed';document.querySelector('#result')!.textContent=String(e);throw e})
