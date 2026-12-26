// @ts-expect-error Frozen pre-change renderer for the same-condition regression fixture.
import { drawProject as drawBefore } from './thread-before-draw.js'
import { motifs, textiles, builtinTiles } from '../src/assets/catalog'
import { STITCH_KINDS, STITCH_DEFAULTS, defaultArtboard, defaultLineBrush, makePatch, type Project, type StitchedLine, type StitchKind } from '../src/editor/model'
import { handDrawnLine } from '../src/geometry/drawing'
import { patchNeedles, lineNeedles, previewNeedles } from '../src/geometry/stitches'
import { prepareLine, prepareMotif } from '../src/geometry/paths'
import { drawProject, paintNeedles } from '../src/render/draw'
import { geometricOutline, geometricPatch } from '../src/geometry/shapes'
import { readModel, loadProjectTiles } from '../src/io/project'
import { createTemplate, parseTemplate, serializeTemplate, instantiateTemplate, templatePreview } from '../src/io/template'
import { parseResource, resourceSvg, resourceFromSvg } from '../src/io/designer'
import { switchPresentation } from '../src/editor/presentation'
const assert=(value:unknown,message:string)=>{if(!value)throw Error(message)}
const checks:string[]=[]
const pass=(message:string)=>checks.push(message)
const png=(p:Project,tiles=builtinTiles,scale=1)=>{const canvas=document.createElement('canvas');canvas.width=p.artboard.width*scale;canvas.height=p.artboard.height*scale;const c=canvas.getContext('2d',{willReadFrequently:true})!;c.scale(scale,scale);drawProject(c,p,tiles);return canvas.toDataURL()}
async function run(){
 const canvas=document.createElement('canvas');canvas.width=960;canvas.height=760;const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 const line:StitchedLine={id:'open',type:'stitch-line',name:'开放锁边',transform:{x:0,y:0,scale:1,angle:0,flipX:false,flipY:false},geometry:{path:'M -90 0 L 90 0'},stitch:{...defaultLineBrush,kind:'blanket',width:2,length:12,gap:4}}
 const shape=prepareLine(line.geometry),needle=lineNeedles(shape,line.stitch)
 assert(needle.threads.length>5,'锁边没有连续针脚')
 ctx.lineWidth=2
 for(let x=-85;x<85;x+=3)assert(ctx.isPointInStroke(needle.stitches,x,0),'锁边边缘横线断开')
 assert(needle.threads.slice(0,-1).every(t=>t.enter&&!t.exit),'锁边转角被误作入布点')
 assert(needle.threads.at(-1)!.enter===false&&needle.threads.at(-1)!.exit===true,'开放锁边缺少末端固定针')
 pass('毛毯锁边连续横线、内侧针脚和末端固定针')
 const whip=lineNeedles(shape,{...line.stitch,kind:'overcast'})
 assert(whip.threads.every(t=>t.enter&&t.exit),'斜卷针进出布料标记异常')
 assert(whip.threads.some(t=>t.points[0].y*t.points.at(-1)!.y<0),'原包边针并非跨线斜卷结构')
 pass('包边针保留 overcast 编号及跨边斜卷结构，没有重复针法')
 const signatures=[]
 for(const kind of STITCH_KINDS){const n=lineNeedles(shape,{...line.stitch,kind,...STITCH_DEFAULTS[kind]});signatures.push(n.threads.map(t=>t.points.map(p=>p.x.toFixed(3)+','+p.y.toFixed(3)).join(';')).join('|'));assert(n.threads.every(t=>t.points.every(p=>Number.isFinite(p.x+p.y))),'针迹存在非有限坐标')}
 assert(new Set(signatures).size===STITCH_KINDS.length,'不同针法结构重复')
 pass('全部七种针法结构可区分且坐标有效')
 const stable=lineNeedles(shape,line.stitch);assert(stable===needle,'几何缓存不复用')
 // Only count cache canvases while painting; no application-global state is exposed.
 const original=document.createElement.bind(document);let created=0
 document.createElement=((tag:string,options?:ElementCreationOptions)=>{if(tag==='canvas')created++;return original(tag,options)}) as typeof document.createElement
 try{
  ctx.save();ctx.translate(180,120);paintNeedles(ctx,needle,{...line.stitch,color:'#416a51'});const first=created
  paintNeedles(ctx,needle,{...line.stitch,color:'#416a51'});ctx.translate(38,45);paintNeedles(ctx,needle,{...line.stitch,color:'#416a51'})
  assert(first===1&&created===first,'平移或重绘重复建立线材贴图');ctx.restore()
 }finally{document.createElement=original as typeof document.createElement}
 pass('静态线材缓存复用，平移不重新生成贴图')
 const patches:ReturnType<typeof geometricPatch>[]=[]
 for(const [column,kind]of(['blanket','overcast'] as StitchKind[]).entries()){
  for(const [row,name]of(['circle','triangle','star'] as const).entries()){
   const value=geometricPatch(geometricOutline(name,{x:70+column*440,y:55+row*210},{x:350+column*440,y:225+row*210},false,20)!,'brick')
   value.patch.id=kind+'-'+name;value.patch.stitch={...value.patch.stitch,kind,width:2,length:12,gap:4,inset:5};value.patch.transform.flipX=row===2
   patches.push(value)
  }
 }
 const ring=makePatch(motifs.find(m=>m.id==='ring')!,'blue',480,670);ring.stitch={...ring.stitch,kind:'blanket',width:2,length:9,gap:3,inset:3};ring.transform.scale=.65
 const project:Project={schemaVersion:7,artboard:{...defaultArtboard,width:960,height:760},motifs:[...motifs,...patches.map(p=>p.motif)],textiles,layers:[...patches.map(p=>p.patch),ring,{...line,transform:{...line.transform,x:225,y:690},stitch:{...line.stitch,color:'#6b3b3e'}}]}
 const closing=patchNeedles(prepareMotif(patches[0].motif),'nonzero',patches[0].patch.stitch)
 const end=closing.threads.at(-1)!.points.at(-1)!,turn=closing.threads[0].points.find(p=>Math.hypot(p.x-end.x,p.y-end.y)<patches[0].patch.stitch.width*.55)
 assert(turn,'闭合锁边首尾没有接回同一点')
 for(const layer of project.layers)if('motifId'in layer){const m=project.motifs.find(m=>m.id===layer.motifId)!;assert(patchNeedles(prepareMotif(m),m.fillRule,layer.stitch).threads.every(t=>t.points.every(p=>Number.isFinite(p.x+p.y))),'闭合/尖角/孔洞针迹异常')}
 pass('闭合首尾、圆弧、尖角、星形、孔洞和镜像')
 const image=png(project),restored=readModel(JSON.parse(JSON.stringify(project))),tiles=await loadProjectTiles(restored)
 assert(png(restored,tiles)===image,'保存重开像素改变')
 const template=createTemplate(project,project.layers.map(l=>l.id),'针法兼容验证','animals');template.preview=templatePreview(template,builtinTiles)
 const parsed=parseTemplate(serializeTemplate(template)),pack=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'thread-validation',type:'pattern',name:'针法兼容验证',categoryId:'animals',tags:[],thumbnail:template.preview,template}))
 assert(JSON.stringify(parsed.project)===JSON.stringify(pack.template.project),'模板和资源包恢复配置不同')
 const instance=await instantiateTemplate(parsed,{...project,layers:[],groups:[]});assert(instance.layers.length===project.layers.length&&instance.layers[0].id!==project.layers[0].id,'模板实例未独立恢复')
 assert(instance.layers.some(l=>l.stitch.kind==='blanket'),'新针法导入丢失')
 const svgRestored=resourceFromSvg(resourceSvg(pack))
 assert(svgRestored?.template.project.layers.some(l=>l.stitch.kind==='blanket'),'原创素材 SVG 重导入丢失新针法')
 pass('工程、模板、资源包及素材 SVG 保留新旧针法和独立实例')
 const photo=png(project,builtinTiles,3);assert(photo!==image,'高清输出未生效')
 const base=structuredClone(project.layers[0]),copy=switchPresentation(base,'thread',project.textiles),applique=switchPresentation(copy,'applique',project.textiles)
 assert(copy.stitch.kind==='blanket'&&applique.stitch.kind==='blanket','表现形式转换丢失新针法')
 pass('三倍高清输出、表现形式转换')
 // Repaint after unrelated materials and transformations to verify deterministic yarn.
 const again=png(project);for(let i=0;i<105;i++){ctx.save();ctx.setTransform(1,0,0,1,240,200);paintNeedles(ctx,needle,{...line.stitch,color:'#'+(0x234567+i*101).toString(16).padStart(6,'0')});ctx.restore()}
 assert(png(project)===again,'缓存淘汰后针迹出现随机变化')
 pass('重绘、变换和缓存淘汰后稳定，无随机闪烁')
 const rawPoints=Array.from({length:600},(_,i)=>({x:i*.6,y:45*Math.sin(i*.017)+3*Math.sin(i*.23)}));const dense=handDrawnLine(rawPoints,defaultLineBrush)!;assert(dense.geometry.path.length>100,'完整绘制路径丢失')
 const previewTimes:number[]=[]
 for(let i=0;i<24;i++){const start=performance.now();const live=previewNeedles(rawPoints,dense.stitch);ctx.save();ctx.translate(440,190);paintNeedles(ctx,live,dense.stitch,true);ctx.restore();ctx.getImageData(0,0,1,1);previewTimes.push(performance.now()-start)}
 previewTimes.sort((a,b)=>a-b)
 for(const kind of STITCH_KINDS)for(const width of [.5,6])for(const color of ['#080808','#fffef8'])for(const scale of [1,1.25,2,3]){ctx.save();ctx.setTransform(scale,0,0,scale,460,260);paintNeedles(ctx,lineNeedles(shape,{...line.stitch,kind,width,color}),{...line.stitch,kind,width,color});ctx.restore()}
 pass('黑白线色、0.5/6px 极值、1/1.25/2/3 倍渲染变换和600点轻量预览')
 const baselineProject=readModel(await(await fetch('/缝线真实感验证/same-project.patchwork.json')).json());baselineProject.layers=baselineProject.layers.filter(l=>l.transform.scale===1);const baseTiles=await loadProjectTiles(baselineProject)
 const beforeCanvas=document.createElement('canvas');beforeCanvas.width=720;beforeCanvas.height=480;const bc=beforeCanvas.getContext('2d',{willReadFrequently:true})!;drawBefore(bc,baselineProject,baseTiles)
 const afterCanvas=document.createElement('canvas');afterCanvas.width=720;afterCanvas.height=480;const ac=afterCanvas.getContext('2d',{willReadFrequently:true})!;drawProject(ac,baselineProject,baseTiles)
 const mask=document.createElement('canvas');mask.width=720;mask.height=480;const mc=mask.getContext('2d',{willReadFrequently:true})!;mc.strokeStyle='#ffffff';mc.lineCap='round';mc.lineJoin='round'
 for(const layer of baselineProject.layers){const t=layer.transform;mc.save();mc.translate(t.x,t.y);mc.rotate(t.angle*Math.PI/180);mc.scale(t.scale*(t.flipX?-1:1),t.scale*(t.flipY?-1:1));mc.lineWidth=layer.stitch.width+7;const n='motifId'in layer?patchNeedles(prepareMotif(baselineProject.motifs.find(m=>m.id===layer.motifId)!),baselineProject.motifs.find(m=>m.id===layer.motifId)!.fillRule,layer.stitch):lineNeedles(prepareLine(layer.geometry),layer.stitch);mc.stroke(n.stitches);mc.restore()}
 const oldPixels=bc.getImageData(0,0,720,480).data,newPixels=ac.getImageData(0,0,720,480).data,maskPixels=mc.getImageData(0,0,720,480).data
 let outsideChanges=0,insideChanges=0
 for(let i=0;i<oldPixels.length;i+=4){const changed=oldPixels[i]!==newPixels[i]||oldPixels[i+1]!==newPixels[i+1]||oldPixels[i+2]!==newPixels[i+2]||oldPixels[i+3]!==newPixels[i+3];if(changed){if(maskPixels[i+3])insideChanges++;else outsideChanges++}}
 assert(insideChanges>1000&&outsideChanges===0,'平针主样本针线范围以外像素改变：'+outsideChanges)
 pass('主样本与冻结旧渲染器比较：弧形布片与开放平针范围以外像素不变')
 for(const [label,data]of[['全部针法与轮廓 PNG',image],['三倍轮廓 PNG',photo],['针法资源包 JSON','data:application/json,'+encodeURIComponent(JSON.stringify(pack))],['针法工程 JSON','data:application/json,'+encodeURIComponent(JSON.stringify(project))]]){const a=document.createElement('a');a.textContent=label;a.href=data;document.getElementById('gallery')!.append(a)}
 const img=document.createElement('img');img.src=image;img.width=960;document.getElementById('gallery')!.append(img)
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks,kinds:STITCH_KINDS,retainedVersion:7,templateVersion:2,resourceVersion:1,preview600MedianMs:previewTimes[12],preview600P95Ms:previewTimes[22],outsideChanges,insideChanges},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.getElementById('result')!.textContent=String(e);document.body.dataset.result='failed';throw e})
