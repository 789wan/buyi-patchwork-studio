import {makeLettering} from '../src/geometry/lettering'
import {defaultArtboard,isLettering,isStitchedLine,type Project} from '../src/editor/model'
import {textiles,builtinTiles} from '../src/assets/catalog'
import {drawProject} from '../src/render/draw'
import {readModel,loadProjectTiles} from '../src/io/project'
import {createTemplate,serializeTemplate,parseTemplate,instantiateTemplate,templatePreview} from '../src/io/template'
import {parseResource,resourceFromSvg,resourceSvg} from '../src/io/designer'
import {historyReducer,startHistory} from '../src/editor/history'
import {switchPresentation} from '../src/editor/presentation'
import {prepareLine} from '../src/geometry/paths'
import {editModeStitch} from '../src/editor/presentation'
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
async function run(){
 await document.fonts.ready
 const color='#a074b4',checks:string[]=[],cases:unknown[]=[]
 const render=(p:Project,tiles=builtinTiles)=>{const c=document.createElement('canvas');c.width=p.artboard.width;c.height=p.artboard.height;drawProject(c.getContext('2d',{willReadFrequently:true})!,p,tiles);return c.toDataURL()}
 let sample:Project|undefined
 for(const [text,size]of [['守拙',96],['Hello 2026',72],['你好\nPatchwork',76],['一针一线皆是心意，守拙布艺',80],['B8O中文！？',96],['O0Oo',140],['I l 1 T H',110]] as const){
  const start=performance.now(),result=makeLettering({text,size,color},defaultArtboard,'linen'),p:Project={schemaVersion:7,artboard:defaultArtboard,textiles,...result}
  assert(result.layers.length>0&&result.layers.every(l=>prepareLine(l.geometry).contours.length<=40&&!/[zZ]/.test(l.geometry.path)),'没有生成有效矢量字形')
  assert(result.layers.every(l=>isLettering(l)&&l.stitch.kind==='running'&&l.stitch.gap===0&&l.stitch.color===color),'没有使用真实缝线表现形式')
  const first=render(p),restored=readModel(JSON.parse(JSON.stringify(p))),tiles=await loadProjectTiles(restored);assert(render(restored,tiles)===first,'绣字工程像素重开变化')
  const img=document.createElement('img');img.src=first;img.width=300;document.getElementById('gallery')!.append(img)
  cases.push({text,layers:p.layers.length,contours:result.layers.map(l=>prepareLine(l.geometry).contours.length),durationMs:performance.now()-start})
  if(!sample)sample=p
 }
 checks.push('中文、大小写英文、数字、标点、换行；开放中心笔画矢量及固定平针零间距')
 const p=sample!,before=render(p),template=createTemplate(p,p.layers.map(l=>l.id),'守拙绣字','letters');template.preview=templatePreview(template,builtinTiles)
 const parsed=parseTemplate(serializeTemplate(template)),pack=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'lettering-test',type:'element',name:'守拙绣字',categoryId:'letters',tags:[],thumbnail:template.preview,template:parsed}))
 assert(resourceFromSvg(resourceSvg(pack))?.template.project.layers.length===p.layers.length,'原创SVG恢复丢失绣字')
 const instance=await instantiateTemplate(parsed,{...p,layers:[],groups:[]});assert(instance.layers.length===p.layers.length&&instance.layers[0].id!==p.layers[0].id,'文字模板实例不独立')
 let state=startHistory({...p,layers:[],groups:[]});state=historyReducer(state,{type:'edit',update:()=>p});state=historyReducer(state,{type:'undo'});assert(state.present.layers.length===0,'撤销未整体移除绣字');state=historyReducer(state,{type:'redo'});assert(render(state.present)===before,'重做改变绣字')
 for(const mode of ['patchwork','applique','thread'] as const)assert(p.layers.every(l=>switchPresentation(l,mode,p.textiles)===l),'固定单线绣字被转换为布片')
 const locked=editModeStitch(p.layers[0],{kind:'chain',gap:12,width:6,length:30,color:'#a4503c'});assert(locked.stitch.kind==='running'&&locked.stitch.gap===0&&locked.stitch.width===1.8&&locked.stitch.length===5&&locked.stitch.color==='#a4503c','绣字参数未锁定')
 assert(pack.template.project.layers.every(isLettering),'资源包丢失单线绣字标记')
 const loop=makeLettering({text:'O',size:120,color},defaultArtboard);assert(loop.layers.length===1&&prepareLine(loop.layers[0].geometry).contours.length===1,'O 应只有一条中心环线，不能有内外双轮廓')
 const repeat=makeLettering({text:'守拙',size:96,color},defaultArtboard);assert(repeat.layers.every((l,i)=>isStitchedLine(p.layers[i])&&l.geometry.path===(p.layers[i] as typeof l).geometry.path),'手写起伏不能稳定复现')
 checks.push('保存重开像素一致、模板、资源包、SVG元数据、独立实例、撤销重做、固定针法与单线环')
 for(const text of ['   ','😀','字'.repeat(25),'a\nb\nc\nd']){let failed=false;try{makeLettering({text,size:80,color},defaultArtboard,'linen')}catch{failed=true}assert(failed,'无效输入未拦截')}
 checks.push('空白、表情、超长和超行数输入拦截')
 const old=readModel(await(await fetch('../画布稳定与绣字验证/ui-lettering.patchwork.json')).json());assert(old.layers.length===4&&old.layers.every(l=>!isLettering(l))&&old.layers.every(l=>l.presentation==='thread'),'旧描边绣字工程被改写');render(old);checks.push('旧描边绣字工程继续保留原结构与表现形式')
 for(const [name,uri]of [['字形PNG',before],['工程JSON','data:application/json,'+encodeURIComponent(JSON.stringify(p))],['资源包JSON','data:application/json,'+encodeURIComponent(JSON.stringify(pack))]]){const a=document.createElement('a');a.textContent=name;a.href=uri;document.getElementById('gallery')!.append(a)}
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks,cases,schema:7},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.body.dataset.result='failed';document.getElementById('result')!.textContent=String(e);throw e})
