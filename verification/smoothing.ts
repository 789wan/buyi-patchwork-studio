import { smoothDrawingPath } from '../src/geometry/smoothing'
import { handDrawnLine, handDrawnPatch } from '../src/geometry/drawing'
import { defaultArtboard, defaultLineBrush, STITCH_KINDS } from '../src/editor/model'
import { motifs, textiles, builtinTiles } from '../src/assets/catalog'
import { measureContour } from '../src/geometry/paths'
import { createTemplate, parseTemplate, serializeTemplate, instantiateTemplate, templatePreview } from '../src/io/template'
import { readModel } from '../src/io/project'
import { parseResource } from '../src/io/designer'
import { drawProject } from '../src/render/draw'
import legacy from '../src/resources/patterns/tomato-garden.json?raw'
const assert=(condition:unknown,message:string)=>{if(!condition)throw Error(message)}
const stable=(v:unknown):string=>JSON.stringify(v,(_,value)=>value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])) : value)
try {
 const noisy=Array.from({length:501},(_,i)=>({x:i+100,y:200+30*Math.sin(i/85)+2.5*Math.sin(i*2)}))
 const errors=[0,20,60,100].map(strength=>{
  const d=smoothDrawingPath(noisy,false,strength),curve=measureContour(d)
  const samples=Array.from({length:501},(_,i)=>curve.path.getPointAtLength(i*curve.length/500))
  return Math.sqrt(samples.reduce((s,p)=>s+(p.y-200-30*Math.sin((p.x-100)/85))**2,0)/samples.length)
 })
 assert(errors[2]<errors[0]*.65 && errors[3]<errors[1],'去抖强度无合理差异')
 const raw=smoothDrawingPath(noisy,false,0)
 assert(!raw.includes('C')&&!raw.includes('Q'),'0% 仍有额外拟合')
 const circle=Array.from({length:360},(_,i)=>{const a=i*Math.PI/180,r=100+1.2*Math.sin(i*1.7);return {x:250+r*Math.cos(a),y:300+r*Math.sin(a)}})
 const path=smoothDrawingPath(circle,true,60)
 const tokens=path.match(/-?\d+(?:\.\d+)?/g)!.map(Number),start=tokens.slice(0,2),first=tokens.slice(2,4),last=tokens.slice(-4,-2),end=tokens.slice(-2)
 assert(Math.hypot(start[0]-end[0],start[1]-end[1])<.002,'闭合点不重合')
 const u=[first[0]-start[0],first[1]-start[1]],v=[end[0]-last[0],end[1]-last[1]]
 assert((u[0]*v[0]+u[1]*v[1])/Math.hypot(...u)/Math.hypot(...v)>.999,'闭合接缝不相切')
 const square=[{x:100,y:100},{x:300,y:100},{x:300,y:300},{x:100,y:300}]
 const corners=measureContour(smoothDrawingPath(square,true,100))
 for(const p of square) assert(Array.from({length:1601},(_,i)=>corners.path.getPointAtLength(i*corners.length/1600)).some(q=>Math.hypot(q.x-p.x,q.y-p.y)<1.6),'有意尖角丢失')
 const patch=handDrawnPatch(circle,'brick',60)!,line=handDrawnLine(noisy,defaultLineBrush,'测试曲线',60)!
 assert(!!patch&&!!line,'未生成矢量对象')
 const project={schemaVersion:7 as const,artboard:defaultArtboard,motifs:[...motifs,patch.motif],textiles,layers:[patch.patch,line]}
 const saved=JSON.stringify(project),restored=readModel(JSON.parse(saved))
 assert(stable(restored.layers)===stable(project.layers),'工程重开改变路径')
 const template=createTemplate(project,project.layers.map(l=>l.id),'平滑图案')
 template.preview=''
 const parsed=parseTemplate(serializeTemplate(template)),added=await instantiateTemplate(parsed,project)
 assert(added.project.layers.length===4 && added.layers[0].id!==patch.patch.id,'模板实例不独立')
 const canvas=document.createElement('canvas');canvas.width=720;canvas.height=960
 const ctx=canvas.getContext('2d')!
 const pixels=()=>{ctx.clearRect(0,0,720,960);drawProject(ctx,project,builtinTiles);return canvas.toDataURL()}
 const before=pixels();ctx.clearRect(0,0,720,960);drawProject(ctx,restored,builtinTiles)
 assert(before===canvas.toDataURL(),'保存重开像素不同')
 const resource=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'smooth',type:'pattern',name:'平滑图案',categoryId:'plants',tags:[],thumbnail:template.preview=templatePreview(template,builtinTiles),template}))
 assert(resource.template.project.layers.length===2,'原创资源包丢失路径')
 assert(parseTemplate(legacy).project.layers.length>0,'旧模板不兼容')
 for(const kind of STITCH_KINDS){line.stitch.kind=kind;patch.patch.stitch.kind=kind;patch.patch.transform.flipX=true;drawProject(ctx,project,builtinTiles)}
 let maxSegments=0
 const times=[]
 for(let run=0;run<30;run++){
  const start=performance.now();smoothDrawingPath(noisy,false,60);times.push(performance.now()-start)
 }
 for(let seed=1;seed<=30;seed++)for(const strength of [1,60,100]){
  const scribble=Array.from({length:600},(_,i)=>({x:400+150*Math.sin(i*seed*.017),y:400+150*Math.cos(i*.071)+Math.sin(i*2)*3}))
  const d=smoothDrawingPath(scribble,true,strength);maxSegments=Math.max(maxSegments,(d.match(/C/g)||[]).length)
  assert(!/NaN|Infinity/.test(d),'非有限路径')
  assert((d.match(/C/g)||[]).length<790,'路径超出现有节点上限')
 }
 times.sort((a,b)=>a-b)
 const visual=document.createElement('div')
 visual.style.cssText='display:flex;gap:20px;background:#fff;padding:16px'
 visual.innerHTML=[0,60,100].map(strength=>'<section><h3>'+strength+'%</h3><svg width="340" height="450" viewBox="0 0 650 800"><path d="'+smoothDrawingPath(noisy,false,strength)+'" fill="none" stroke="#80679c" stroke-width="2"/><path d="'+smoothDrawingPath(circle,true,strength)+'" fill="#e6d8bb" stroke="#80679c" stroke-width="2" transform="translate(0 200)"/><path d="'+smoothDrawingPath(square,true,strength)+'" fill="none" stroke="#b86b50" stroke-width="2" transform="translate(300 400)"/></svg></section>').join('')
 document.body.append(visual)
 document.body.dataset.result='passed'
 document.querySelector('#result')!.textContent=JSON.stringify({passed:true,rms:errors,medianMs:times[15],p95Ms:times[28],maxSegments,checks:['0/20/60/100%','端点/闭合相切','尖角','工程像素重开','模板实例','原创资源包','旧模板','六针法及镜像','600点复杂轨迹']},null,2)
}catch(e){document.body.dataset.result='failed';document.querySelector('#result')!.textContent=String(e);throw e}
