import { importTextile } from '/src/io/textile.ts'
import { parseResource } from '/src/io/designer.ts'
import { loadProjectTiles } from '/src/io/project.ts'

const $=id=>document.getElementById(id), token=new URL(location.href).searchParams.get('token')
let library, rows=[], working=false, checking=false, timer, closed=false
const typeName=type=>type==='element'?'素材':'图案'
const categoryName=id=>library?.categories.find(c=>c.id===id)?.name??id
const element=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el}
async function api(route, data){
 const response=await fetch('/api/'+route,{method:data===undefined?'GET':'POST',headers:{'X-Buyi-Token':token,'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})})
 const value=await response.json();if(!response.ok)throw Error(value.error||'操作未完成。');return value
}
function notice(message){$('notice').hidden=!message;$('notice').textContent=message??''}
function buttons(){
 $('publish').disabled=working||checking||!library||!rows.length||rows.some(r=>r.error)
 $('files').disabled=working||checking||!library
 $('close').disabled=working
 for(const control of $('cards').querySelectorAll('input,select,button'))control.disabled=working||checking
}
async function refresh(){library=await api('catalog');$('library').textContent='灵感库已有 '+library.items.length+' 个资源';$('project-path').textContent=library.root;if(library.recovered)notice('已恢复上一次中断前的资源和应用，可以继续操作。');buttons()}
function select(options,value,onChange){const input=element('select');for(const [id,name]of options){const option=element('option',name);option.value=id;input.append(option)}input.value=value;input.addEventListener('change',()=>onChange(input.value));return input}
function field(name,control,className=''){const label=element('label',undefined,'field '+className);label.append(element('span',name),control);return label}
function render(){
 $('cards').replaceChildren();$('review').hidden=!rows.length
 for(const row of rows){
  const card=element('article',undefined,'card'+(row.error?' error':'')), content=element('div'), top=element('div',undefined,'card-top')
  const image=element('img');image.alt='';if(row.pack)image.src=row.pack.thumbnail
  top.append(element('div',row.filename,'filename'));const remove=element('button','移除','subtle');remove.addEventListener('click',()=>{rows=rows.filter(r=>r!==row);render()});top.append(remove);content.append(top)
  if(row.error)content.append(element('p',row.error))
  else{
   const fields=element('div',undefined,'fields'), name=element('input');name.value=row.name;name.maxLength=90;name.addEventListener('input',()=>row.name=name.value)
   fields.append(field('显示名称',name),field('放入',select([['element','素材'],['pattern','图案']],row.type,v=>row.type=v)),field('分类',select(library.categories.map(c=>[c.id,c.name]),row.categoryId,v=>row.categoryId=v)))
   const targets=[['','新建一份资源'],...library.items.filter(item=>item.replaceable).map(item=>[item.id,'更新：'+item.name+'（'+typeName(item.type)+' / '+categoryName(item.categoryId)+'）'])]
   fields.append(field('保存方式',select(targets,row.targetId,v=>{row.targetId=v;render()}),'target'));content.append(fields)
   content.append(element('p',row.pack.template.project.layers.length+' 个可编辑图层 · '+(row.targetId?'将替换所选已有条目，原文件会自动备份。':'将新增到正式灵感库。'),'card-note'))
  }
  card.append(image,content);$('cards').append(card)
 }
 buttons()
}
$('files').addEventListener('change',async event=>{
 const files=[...event.target.files];event.target.value='';notice('');$('result').hidden=true
 if(rows.length+files.length>20){notice('每批最多 20 个文件，请分批更新。');return}
 if(rows.reduce((sum,r)=>sum+r.bytes,0)+files.reduce((sum,f)=>sum+f.size,0)>60_000_000){notice('本批文件较大，请控制在 60 MB 内并分批更新。');return}
 checking=true;buttons()
 try{
  for(const file of files){
   const row={filename:file.name,bytes:file.size,error:null}
   try{
    if(!file.name.endsWith('.buyi-resource.json'))throw Error('请选择名称以 .buyi-resource.json 结尾的资源包。')
    if(file.size>31_000_000)throw Error('单个资源包不能超过 31 MB。')
    const pack=parseResource(await file.text());await loadProjectTiles(pack.template.project)
    const cover=new Image();cover.src=pack.thumbnail;await cover.decode()
    if(rows.some(r=>r.pack?.id===pack.id))throw Error('这个来源的资源包已在本批列表中，请移除重复文件。')
    const matches=library.items.filter(item=>item.replaceable&&item.sourceId===pack.id)
    Object.assign(row,{pack,name:pack.name,type:pack.type,categoryId:library.categories.some(c=>c.id===pack.categoryId)?pack.categoryId:'decorations',targetId:matches.length===1?matches[0].id:''})
   }catch(error){row.error='无法入库：'+error.message}
   rows.push(row)
  }
 }finally{checking=false;render()}
})
$('publish').addEventListener('click',()=>{
 notice('');$('confirm-list').replaceChildren()
 for(const row of rows){
  if(!row.name.trim()){notice('请填写每个资源的显示名称。');return}
  const old=library.items.find(r=>r.id===row.targetId)
  $('confirm-list').append(element('li',(old?'更新「'+old.name+'」为':'新增')+'「'+row.name+'」 → '+typeName(row.type)+' / '+categoryName(row.categoryId)))
 }
 $('confirm').showModal()
})
$('cancel').addEventListener('click',()=>$('confirm').close())
$('confirm-publish').addEventListener('click',async()=>{
 $('confirm').close();working=true;buttons();$('result').hidden=true;$('progress').hidden=false;$('stage').textContent='正在准备备份和构建…';$('log').textContent='';notice('')
 try{await api('publish',{revision:library.revision,rows:rows.map(({pack,name,type,categoryId,targetId})=>({pack,name,type,categoryId,targetId}))});await poll()}
 catch(error){notice(error.message);working=false;buttons()}
})
async function poll(){
 try{
  const job=await api('job');if(!job)throw Error('更新任务不存在，请重新打开工具。')
  $('log').textContent=job.messages.join('\n\n')
  const human=job.messages.filter(m=>!m.includes('\u001b')&&/^(正在|构建已通过|更新未完成)/.test(m)).at(-1)
  if(human)$('stage').textContent=human
  if(job.state==='running'){timer=setTimeout(poll,900);return}
  working=false
  if(job.state==='error'){
   $('stage').textContent='本次更新未完成';notice(job.error);await refresh();render();return
  }
  $('stage').textContent='更新完成';$('result-list').replaceChildren()
  for(const item of job.result.items)$('result-list').append(element('p',item.action+'「'+item.name+'」 · 灵感 → '+typeName(item.type)+' → '+categoryName(item.categoryId),'result-item'))
  $('application-path').textContent=job.result.application;$('backup-path').textContent=job.result.backup;$('result').hidden=false
  rows=[];await refresh();await loadEditions();render();$('result').scrollIntoView({behavior:'smooth',block:'center'})
 }catch(error){
  $('stage').textContent='暂时无法连接工具';notice('请保留项目文件夹，重新双击「资源入库工具.cmd」。若更新被中断，下次启动会尝试恢复备份。详情：'+error.message);working=false;buttons()
 }
}
$('open').addEventListener('click',()=>api('open',{}).catch(error=>notice(error.message)))
$('folder').addEventListener('click',()=>api('folder',{}).catch(error=>notice(error.message)))
$('close').addEventListener('click',async()=>{
 try{await api('shutdown',{});closed=true;clearTimeout(timer);$('close').disabled=true;$('publish').disabled=true;$('files').disabled=true;$('library').textContent='工具已关闭';notice('本次操作已结束。下次双击项目中的「资源入库工具.cmd」即可重新打开。')}
 catch(error){notice(error.message)}
})
window.addEventListener('beforeunload',event=>{if(working&&!closed){event.preventDefault();event.returnValue=''}})
refresh().catch(error=>{notice('无法读取资源库：'+error.message);buttons()})

// Edition controls stay in the local authoring tool.
let editionState,edBusy=false,dirty=false
const edStatus=(message,error=false)=>{
 $('ed-status').textContent=message
 $('ed-status').dataset.error=String(error)
}
function edCount(){
 const c=editionState.config
 $('ed-count').textContent='Free  ·  素材 '+c.elements.length+'/30  ·  案例 '+c.patterns.length+'/3  ·  布料 '+c.textiles.length+'  ·  针法 '+c.stitches.length
}
function editionField(name,type='text'){
 const input=element('input')
 input.type=type
 input.setAttribute('aria-label',name)
 return input
}
function renderEditions(){
 const {config:c,items,fabrics,stitchNames}=editionState
 const host=$('ed-fields')
 host.replaceChildren()
 const groups=[
   ['elements','拼布素材',items.filter(i=>i.type==='element')],
   ['patterns','灵感案例',items.filter(i=>i.type==='pattern')],
   ['textiles','布料纹理',fabrics],
   ['stitches','缝线针法',Object.entries(stitchNames).map(([id,name])=>({id,name}))]
 ]
 for(const [key,title,options] of groups){
   const details=element('details'),grid=element('div',undefined,'edition-grid')
   details.append(element('summary',title+' · '+options.length+' 款'),grid)
   for(const option of options){
     const label=element('label'),input=editionField(option.name,'checkbox')
     input.checked=c[key].includes(option.id)
     input.disabled=['brick','burlap-light','running','back'].includes(option.id)
     input.onchange=()=>{
       c[key]=input.checked?[...c[key],option.id]:c[key].filter(id=>id!==option.id)
       dirty=true;edCount()
     }
     label.append(input,document.createTextNode(option.name))
     grid.append(label)
   }
   for(const id of c[key].filter(id=>!options.some(i=>i.id===id))){
     const invalid=element('button','移除失效项 '+id,'button')
     invalid.onclick=()=>{c[key]=c[key].filter(i=>i!==id);dirty=true;renderEditions()}
     grid.append(invalid)
   }
   host.append(details)
 }
 const meta=element('div',undefined,'edition-meta')
 for(const [id,title] of [['free','免费版 Free'],['pro','高级版 Pro']]){
   const card=element('div')
   card.append(element('h2',title))
   for(const [key,name] of [['version','版本号'],['notes','更新说明'],['appId','工具 appId（未分配可留空）']]){
     const label=element('label',name),input=editionField(title+name)
     input.value=c[id][key]
     input.oninput=()=>{c[id][key]=input.value.trim();dirty=true}
     label.append(input);card.append(label)
   }
   meta.append(card)
 }
 const toggle=editionField('开启高级版购买跳转','checkbox'),label=element('label',undefined,'edition-actions')
 toggle.checked=c.upgrade
 toggle.onchange=()=>{c.upgrade=toggle.checked;dirty=true}
 label.append(toggle,document.createTextNode('已确认 Pro 上架且同主体有导流权限，开启 Free 到 Pro 的购买跳转'))
 host.append(meta,label,element('p','免费版始终展示高级版介绍。未上架时保持此项关闭，显示“即将开放”；填写两个 appId 并确认权限后再开启跳转、重打免费版。','hint'))
 const select=$('ed-replace')
 select.replaceChildren(new Option('新增布料（默认 Pro）',''))
 for(const item of fabrics.filter(f=>f.custom))select.add(new Option('替换 '+item.name,item.id))
 edCount()
}
async function loadEditions(){
 if(edBusy)return
 try{
   editionState=await api('editions')
   dirty=false;renderEditions();$('ed-form').disabled=false
 }catch(e){edStatus(e.message,true)}
}
$('ed-reload').onclick=()=>{
 if(!dirty||confirm('重新读取会丢弃未保存的分级修改，继续吗？')){edStatus('');void loadEditions()}
}
async function editionAction(payload){
 if(edBusy||working)return
 edBusy=true;$('ed-form').disabled=true;$('ed-reload').disabled=true
 edStatus(payload.target?'正在核对依赖、构建并校验 ZIP…':'正在保存…')
 let reload=false
 try{
   const {results,backup}=await api('editions',{...payload,revision:editionState.revision})
   const lines=results.map(r=>r.path+'\n'+r.version+'  ·  '+(r.bytes/1048576).toFixed(2)+' MiB  ·  '+r.elements.length+' 素材 / '+r.patterns.length+' 案例\n'+r.checks.join('\n'))
   edStatus(lines.join('\n\n')||(backup?'本地应用已更新，备份位置 '+backup:payload.fabric?'布料已入库。请重建本地版与设计师版，并按需打包。':'分级与版本信息已保存。'))
   reload=true
 }catch(e){edStatus('未完成：'+e.message,true)}
 finally{edBusy=false;$('ed-form').disabled=false;$('ed-reload').disabled=false}
 if(reload)await loadEditions()
}
$('ed-local').onclick=()=>{
 if(dirty){edStatus('请先保存配置，再重建本地版。',true);return}
 if(confirm('将备份并更新本地普通版和设计师版 HTML。继续吗？'))void editionAction({refreshLocal:true})
}
for(const button of document.querySelectorAll('[data-pack]'))button.onclick=()=>{
 const target=button.dataset.pack
 if(dirty&&['pro','free'].includes(target)&&!confirm('单版打包不会保存另一版本的配置。未保存的其他修改将被丢弃，是否继续？'))return
 void editionAction({target,config:editionState.config})
}
$('ed-fabric').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 if(dirty){edStatus('请先保存配置，再选择布料图片。',true);return}
 try{
   const {textile}=await importTextile(file)
   const replace=$('ed-replace').value
   if(replace&&!confirm('保留编号并替换所选布料？原配置会自动备份。'))return
   await editionAction({fabric:textile,replace})
 }catch(e){edStatus(e.message,true)}
}
window.addEventListener('beforeunload',event=>{if((dirty||edBusy)&&!closed){event.preventDefault();event.returnValue=''}})
void loadEditions()
