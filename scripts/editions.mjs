import {readFile,stat,realpath} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {catalog,inside,validatePackage} from './resource-manager/core.mjs'

export const stitchNames={running:'平针',back:'回针',stem:'茎绣',chain:'链式绣',satin:'缎面绣',overcast:'包边针',blanket:'毛毯锁边'}
export const hash=data=>createHash('sha256').update(data).digest('hex')
const read=async file=>JSON.parse(await readFile(file,'utf8'))
function check(ok,message){if(!ok)throw Error(message)}
export async function inventory(root){
  const {resources,categories,revision}=await catalog(root)
  const [config,presets,custom]=await Promise.all(['release/editions.json','src/assets/presets.json','src/assets/custom.json'].map(file=>read(inside(root,file))))
  const items=resources.filter(r=>!r.id.startsWith('shouzhuo-study-'))
  const fabrics=[...presets.recipe,...presets.checks,['burlap-light','浅色粗麻布']].map(([id,name])=>({id,name}))
  for(const {id,name} of custom)fabrics.push({id,name,custom:true})
  return {config,presets,custom,fabrics,items,categories,stitchNames,revision:hash(revision+JSON.stringify([config,presets,custom]))}
}
function select(ids,all,label,count){
  check(Array.isArray(ids)&&new Set(ids).size===ids.length,label+'编号重复或无效')
  if(count)check(ids.length===count,label+'需要 '+count+' 项，当前 '+ids.length+' 项')
  for(const id of ids)check(all.includes(id),label+'不存在或已换分类：'+id)
}
export async function plan(root,state,edition){
  check(['free','pro'].includes(edition),'版本错误')
  const {config:c,presets,custom,fabrics,items,categories}=state
  const free=edition==='free',meta=c[edition]
  check(/^\d+\.\d+\.\d+$/.test(meta.version)&&typeof meta.notes==='string'&&meta.notes.trim(),'请填写 x.y.z 版本号和更新说明')
  check(typeof meta.appId==='string'&&/^[\w-]{0,128}$/.test(meta.appId)&&!meta.appId.includes('_'),'appId 只能含字母、数字和短横线')
  check(!c.free.appId||c.free.appId!==c.pro.appId,'两个版本不能使用相同 appId')
  const target=free&&c.upgrade===true?c.pro.appId:''
  if(free&&c.upgrade)check(c.free.appId&&/^[a-zA-Z0-9-]{1,128}$/.test(target),'导流前必须配置两个有效 appId')
  const fabricIds=fabrics.map(f=>f.id)
  check(new Set(fabricIds).size===fabricIds.length,'布料编号重复')
  const stitches=free?c.stitches:Object.keys(stitchNames)
  const textiles=free?c.textiles:fabricIds
  if(free){
    select(c.elements,items.filter(r=>r.type==='element'&&!r.letter).map(r=>r.id),'免费素材',30)
    select(c.patterns,items.filter(r=>r.type==='pattern').map(r=>r.id),'免费案例',3)
    select(stitches,Object.keys(stitchNames),'针法')
    select(textiles,fabricIds,'布料')
    for(const id of ['running','back'])check(stitches.includes(id),'绘制及字母需要'+stitchNames[id])
    for(const id of ['brick','burlap-light'])check(textiles.includes(id),'画笔或底布需要 '+id)
  }
  check(textiles.length<=24,'当前工程最多支持 24 款布料，请先检查布料库')
  const entries=items.filter(r=>!free||r.letter||c.elements.includes(r.id)||c.patterns.includes(r.id))
  check(entries.filter(r=>r.letter).map(r=>r.letter).sort().join('')==='ABCDEFGHIJKLMNOPQRSTUVWXYZ','字母库不完整')
  const base=await realpath(resolve(root,'src/resources'))
  const seen=new Set()
  for(const r of entries){
    const requireFabric=id=>check(textiles.includes(id),r.name+' 依赖未开放布料 '+id)
    const requireStitch=id=>check(stitches.includes(id),r.name+' 依赖未开放针法 '+(stitchNames[id]||id))
    if(r.textileId)requireFabric(r.textileId)
    check(categories.some(a=>a.id===r.categoryId),r.name+' 分类不存在')
    for(const file of new Set([r.dataPath,r.thumbnailPath])){
      check(/^\.\/(elements|packages|patterns)\/[\w.-]+\.(svg|png|json|jpg|webp|jpeg)$/i.test(file),'无法识别资源路径 '+file)
      const path=await realpath(inside(base,file))
      check(path.startsWith(base+sep)&&(await stat(path)).size>0,'资源缺失或越界 '+file)
    }
    const raw=await readFile(inside(base,r.dataPath),'utf8')
    const digest=hash(raw)
    check(!seen.has(digest),'发现完全重复的素材 '+r.name)
    seen.add(digest)
    if(r.dataPath.endsWith('.svg')){
      check(/<path\b[^>]*\bd="[^"]+"/.test(raw),'缺少矢量路径 '+r.name)
      continue
    }
    const data=JSON.parse(raw)
    const pack=r.dataFormat==='resource'?data:{format:'buyi-resource',version:1,id:r.id,type:r.type,name:r.name,categoryId:r.categoryId,tags:[],thumbnail:'data:image/png;base64,'+(await readFile(inside(base,r.thumbnailPath))).toString('base64'),template:data}
    if(r.dataFormat!=='resource' && data.preview===r.thumbnailPath)pack.template={...data,preview:pack.thumbnail}
    try{validatePackage(pack)}catch(e){throw Error(r.name+'：'+e.message)}
    const project=pack.template.project
    check(!project.reference,r.name+' 带有私人底稿，请重新导出')
    if(free)for(const t of project.textiles){
      requireFabric(t.id)
      check(!t.imported,r.name+' 含自定义图片布料，请放入 Pro')
    }
    function visit(node){
      if(!node||typeof node!=='object')return
      if(node.kind)requireStitch(node.kind)
      for(const value of Object.values(node))visit(value)
    }
    visit(project)
    if(project.artboard?.finish?.mode==='wrap')requireStitch('overcast')
    if(project.artboard?.finish?.mode==='blanket')requireStitch('blanket')
  }
  return {edition,meta,target,entries,categories,stitches,textiles,
    presets:{recipe:presets.recipe.filter(([id])=>textiles.includes(id)),checks:presets.checks.filter(([id])=>textiles.includes(id))},
    custom:custom.filter(t=>textiles.includes(t.id))}
}

// Publish only names and raster covers of excluded designs, never their editable data.
export async function upgradePreview(root,state,p){
  if(p.edition!=='free')return {previews:[],fabrics:[],stitches:[],totals:{elements:0,patterns:0,textiles:0,stitches:0}}
  const base=await realpath(resolve(root,'src/resources'))
  const previews=[]
  for(const item of state.items.filter(r=>!r.letter&&!p.entries.some(e=>e.id===r.id))){
    let cover=''
    const ext=/\.(png|jpe?g|webp)$/i.exec(item.thumbnailPath)?.[1]?.toLowerCase()
    // SVG sources can contain the editable geometry, so do not ship them as previews.
    if(ext){
      check(/^\.\/(patterns|packages)\/[\w.-]+\.(png|jpe?g|webp)$/i.test(item.thumbnailPath),'预览封面路径无效')
      const file=await realpath(inside(base,item.thumbnailPath))
      check(file.startsWith(base+sep),'预览封面路径越界')
      const bytes=await readFile(file)
      cover='data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+bytes.toString('base64')
    }
    previews.push({id:item.id,name:item.name,type:item.type,categoryId:item.categoryId,cover})
  }
  return {previews,fabrics:state.fabrics.filter(f=>!p.textiles.includes(f.id)).map(({id,name})=>({key:'preview-'+hash(id).slice(0,12),name})),
    stitches:Object.keys(stitchNames).filter(id=>!p.stitches.includes(id)),
    totals:{elements:state.items.filter(r=>r.type==='element'&&!r.letter).length,
      patterns:state.items.filter(r=>r.type==='pattern').length,textiles:state.fabrics.length,stitches:Object.keys(stitchNames).length}}
}

// Substitute the selected index and literal file paths before Vite resolves glob imports.
export function editionPlugin(plan){
  const {entries,categories,presets,custom}=plan
  const data=entries.map(r=>r.dataPath)
  const paths={
    files:data.filter(f=>f.endsWith('.svg')),
    covers:entries.map(r=>r.thumbnailPath).filter(f=>!f.startsWith('./elements/')),
    templates:data.filter(f=>f.startsWith('./patterns/')),
    packages:data.filter(f=>f.startsWith('./packages/'))
  }
  return {name:'buyi-edition',enforce:'pre',async load(id){
    if(id.endsWith('/src/xhs/upgradeCatalog.ts'))return 'export const upgradeCatalog='+JSON.stringify(plan.upgradeCatalog)
    if(id.endsWith('/src/resources/manifest.ts'))return 'export const categories='+JSON.stringify([{id:'all',name:'全部'},...categories])+';export const resources='+JSON.stringify(entries)
    if(id.endsWith('/src/assets/presets.json'))return JSON.stringify(presets)
    if(id.endsWith('/src/assets/custom.json'))return JSON.stringify(custom)
    if(id.endsWith('/src/resources/library.ts')||id.endsWith('/src/resources/patterns.ts')){
      const code=await readFile(id,'utf8')
      return code.replace(/const (files|covers|templates|packages) = import\.meta\.glob<string>\('[^']+'[^\n]+/g,(line,name)=>{
        if(!paths[name].length)return 'const '+name+':Record<string,string> = {}'
        return line.replace(/'[^']+'/,JSON.stringify([...new Set(paths[name])]))
      })
    }
  }}
}
