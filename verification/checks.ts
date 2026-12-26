import { textiles, builtinTiles, motifs } from '../src/assets/catalog'
import { checkTileFor } from '../src/assets/check'
import { makePatch, defaultArtboard, type Project, type Patch } from '../src/editor/model'
import { readModel, loadProjectTiles } from '../src/io/project'
import { createTemplate, serializeTemplate, parseTemplate, instantiateTemplate, templatePreview } from '../src/io/template'
import { parseResource } from '../src/io/designer'
import { editModeFabric, switchPresentation } from '../src/editor/presentation'
import { drawProject } from '../src/render/draw'
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
async function run(){
 const checks=textiles.filter(t=>t.id.startsWith('check-'))
 assert(checks.length===6,'六种新预设缺失')
 const a=makePatch(motifs[0],'gold',220,430),b=makePatch(motifs[3],'gold',480,430)
 a.fabric={...a.fabric,check:{color:'#688866',background:'#f3ecdf',seed:14},scale:.55,angle:32}
 const beforeB=JSON.stringify(b)
 const project:Project={schemaVersion:7,artboard:defaultArtboard,motifs,textiles,layers:[a,b]}
 const canvas=document.createElement('canvas');canvas.width=720;canvas.height=960;const ctx=canvas.getContext('2d')!
 const png=(p:Project)=>{ctx.clearRect(0,0,720,960);drawProject(ctx,p,builtinTiles);return canvas.toDataURL()}
 const baseline=png(project)
 const changed=editModeFabric(a,{check:{...a.fabric.check!,color:'#ad777e'}})
 assert(baseline!==png({...project,layers:[changed,b]}),'修改颜色未更新')
 assert(JSON.stringify(b)===beforeB,'其他布片被修改')
 assert(textiles.find(t=>t.id==='gold')!.check!.color==='#d29841','原始预设被修改')
 const restored=readModel(JSON.parse(JSON.stringify(project)))
 assert(png(restored)===baseline,'工程重开颜色或像素丢失')
 assert(switchPresentation(a,'thread',textiles).modeSettings!.thread!.stitch.color==='#688866','纯缝线未使用格纹自定义主色')
 const solid=editModeFabric(a,{fill:'solid',color:'#bb7744'})
 assert(switchPresentation(solid,'thread',textiles).modeSettings!.thread!.stitch.color==='#bb7744','切换纯色后仍误用格纹主色')
 let mode=switchPresentation(a,'applique',textiles);mode=editModeFabric(mode,{check:{color:'#aa8877',background:'#efe5cd',seed:33}})
 mode=switchPresentation(mode,'patchwork',textiles);mode=editModeFabric(mode,{check:{color:'#7788aa',background:'#e9e7de',seed:33}})
 mode=switchPresentation(mode,'applique',textiles)
 assert(mode.modeSettings!.applique!.fabric!.check!.color==='#aa8877','不同模式配置相互污染')
 const source={...project,layers:[mode,b]}
 const template=createTemplate(source,source.layers.map(l=>l.id),'自定义格纹验证');template.preview=templatePreview(template,builtinTiles)
 const again=parseTemplate(serializeTemplate(template));assert(png(again.project)===png(source),'模板重开像素改变')
 const resource=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'checks',type:'pattern',name:'格纹',categoryId:'basic',tags:[],thumbnail:template.preview,template}))
 assert(png(resource.template.project)===png(source),'资源包丢失颜色')
 const placed=await instantiateTemplate(again,{...project,layers:[]})
 assert((placed.layers[0] as Patch).modeSettings!.applique!.fabric!.check!.color==='#aa8877','重新映射布料编号丢失颜色')
 await loadProjectTiles(resource.template.project)
 for(const raw of [{color:'red',background:'#fff000',seed:1},{color:'#778899',background:'#eeeedd',seed:NaN},{color:'#778899',background:'#eeeedd',seed:1.2}]){
  const bad=structuredClone(project);(bad.layers[0] as Patch).fabric.check=raw
  let failed=false;try{readModel(bad)}catch{failed=true}assert(failed,'非法格纹参数未被校验')
 }
 const tile=checkTileFor({color:'#456a52',background:'#f3ecdf',seed:31}),data=tile.getContext('2d')!
 const mean=(x:number,y:number)=>{const values=data.getImageData(x,y,8,8).data;let sum=0,square=0;for(let i=0;i<values.length;i+=4){const v=(values[i]+values[i+1]+values[i+2])/3;sum+=v;square+=v*v}return {mean:sum/64,variance:square/64-(sum/64)**2}}
 const dark=mean(4,4),half=mean(4,20),light=mean(20,20)
 assert(light.mean>half.mean&&half.mean>dark.mean,'浅色/单向交织/深色交叉层次不正确')
 assert(light.variance>1&&dark.variance>1,'纤维细节丢失')
 for(const t of checks){const figure=document.createElement('figure'),img=document.createElement('img');img.src=t.tile;figure.append(img);figure.append(t.name);document.querySelector('#gallery')!.append(figure)}
 document.body.dataset.result='passed';document.querySelector('#result')!.textContent=JSON.stringify({passed:true,presets:checks.map(t=>t.name),tones:{dark,half,light},checks:['布片独立性','原始预设不变','工程像素重开','模式独立配置','模板及资源包','模板 ID 重映射','非法参数','织物层次和纤维']},null,2)
}
run().catch(e=>{document.body.dataset.result='failed';document.querySelector('#result')!.textContent=String(e);throw e})
