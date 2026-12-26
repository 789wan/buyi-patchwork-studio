import * as fs from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {zipSync,unzipSync} from 'fflate'
import {inventory,hash,plan} from './editions.mjs'
import {buildXhs} from './build-xhs.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const run=promisify(execFile)
const check=(ok,message)=>{if(!ok)throw Error(message)}
const configFile=join(root,'release/editions.json'),customFile=join(root,'src/assets/custom.json')
const tool=join(root,'.resource-tool')
const audit=join(root,'scripts/audit-artifact.mjs')
const exists=file=>fs.access(file).then(()=>true,()=>false)
export async function locked(action){
  await fs.mkdir(tool,{recursive:true})
  const lock=join(tool,'update.lock')
  try{await fs.writeFile(lock,JSON.stringify({pid:process.pid}),{flag:'wx'})}
  catch(e){if(e.code==='EEXIST')throw Error('另一个操作正在进行；如曾中断，请先重启入库工具。');throw e}
  try{
    check(!await exists(join(tool,'active.json')),'请先重新启动入库工具，恢复中断的入库操作。')
    return await action()
  }finally{await fs.unlink(lock)}
}
async function replaceJSON(file,value){
  const name=join(root,'.resource-backups','editions-'+Date.now())
  await fs.mkdir(name,{recursive:true})
  await fs.copyFile(file,join(name,file===configFile?'editions.json':'custom.json'))
  const temp=file+'.'+process.pid+'.tmp'
  await fs.writeFile(temp,JSON.stringify(value,null,2)+'\n')
  await fs.rename(temp,file)
}
export async function editLibrary(input){
  return locked(async()=>{
    const s=await inventory(root)
    check(s.revision===input.revision,'配置已变更，请重新读取后操作。')
    if(input.fabric){
      const {name,tile,representativeColor}=input.fabric
      check(typeof name==='string' && name.trim() && name.length<=70 && /^#[a-f0-9]{6}$/i.test(representativeColor),'请检查布料名称与颜色。')
      check(typeof tile==='string' && tile.length<=820000 && /^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(tile),'请导入有效布料图片。')
      const bytes=Buffer.from(tile.slice(22),'base64')
      check(bytes.length>=32 && bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' && [16,20].every(i=>bytes.readUInt32BE(i)>0&&bytes.readUInt32BE(i)<=384),'请使用 384 像素以内的 PNG 布料。')
      const id=input.replace||'fabric-'+hash(tile).slice(0,18)
      const index=s.custom.findIndex(t=>t.id===id)
      check(!input.replace||index>=0,'只能替换自行添加的布料。')
      check(!s.custom.some(t=>t.tile===tile && t.id!==id),'这款布料已入库。')
      check(index>=0||s.fabrics.length<24,'已达到工程的 24 款布料上限。')
      s.custom[index>=0?index:s.custom.length]={id,name:name.trim(),tile,representativeColor}
      await replaceJSON(customFile,s.custom)
    }else{
      const c=input.config
      check(typeof c?.upgrade==='boolean','分级配置无效')
      const targets=input.target==='pro'?['pro']:input.target==='free'?['free']:['free','pro']
      // A standalone Pro update never overwrites a pending Free selection.
      if(input.target==='pro')s.config.pro=c.pro
      else if(input.target==='free'){
        check(!c.upgrade||c.pro.appId===s.config.pro.appId,'请先保存高级版 appId。')
        s.config={...c,pro:s.config.pro}
      }else s.config=c
      for(const ed of targets)await plan(root,s,ed)
      if(JSON.stringify(s.config)!==JSON.stringify((await inventory(root)).config))await replaceJSON(configFile,s.config)
    }
  })
}
async function buildOne(s,p,stage){
  const {edition,entries,meta,stitches,textiles}=p
  const name='buyi-'+edition,dir=join(stage,edition)
  await buildXhs(dir,p)
  const files={}
  for(const file of (await fs.readdir(dir)).sort()){
    check(['app.js','images.js','index.html','app.css'].includes(file),'意外的打包文件 '+file)
    files[file]=await fs.readFile(join(dir,file))
  }
  check(Object.keys(files).length===4,'构建产物不完整')
  const js=files['app.js'].toString(),html=files['index.html'].toString()
  check(!/<script(?! [^>]*src=)|type="module"|\son\w+=/i.test(html),'入口含内联脚本或非经典脚本')
  for(const file of ['app.js','images.js','app.css'])check(html.includes('"./'+file+'"'),'缺少入口引用 '+file)
  for(const item of s.items.filter(r=>!entries.includes(r)))check(!js.includes(item.dataPath),'排除失败：'+item.name)
  for(const fabric of s.fabrics.filter(t=>!textiles.includes(t.id)))check(!['`','"',"'"].some(q=>js.includes(q+fabric.id+q))&&!s.custom.some(t=>t.id===fabric.id&&js.includes(t.tile)),'布料未隔离：'+fabric.name)
  check(!/shouzhuo-study-|#designer|buyi-designer-resources/.test(js),'含内部资源')
  const unpacked=Object.values(files).reduce((a,b)=>a+b.length,0)
  const zip=Buffer.from(zipSync(files,{level:9,mtime:new Date(2020,0,1)}))
  check(zip.length<=10*1024*1024 && unpacked<=30*1024*1024,'产物超过平台体积上限')
  const restored=unzipSync(zip)
  for(const [key,data] of Object.entries(files))check(data.equals(restored[key]),'压缩校验失败 '+key)
  const path=join(stage,name+'.zip')
  await fs.writeFile(path,zip)
  const checks=[]
  for(const item of [dir,path]){
    const {stdout,stderr}=await run(process.execPath,[audit,item],{cwd:root,windowsHide:true})
    checks.push((stdout+stderr).trim())
  }
  const info={edition,version:meta.version,notes:meta.notes,appId:meta.appId||null,upgradeTarget:p.target||null,
    elements:entries.filter(r=>r.type==='element'&&!r.letter).map(r=>r.id),patterns:entries.filter(r=>r.type==='pattern').map(r=>r.id),
    letters:entries.filter(r=>r.letter).length,stitches,textiles,unpacked,bytes:zip.length,sha256:hash(zip),checks}
  await fs.writeFile(join(stage,name+'.json'),JSON.stringify(info,null,2)+'\n')
  return {name,...info}
}
export async function release(target,revision){
  check(['free','pro','both'].includes(target),'请选择打包版本。')
  return locked(async()=>{
    const s=await inventory(root)
    check(!revision||revision===s.revision,'资源有变动，请重新读取。')
    const plans=await Promise.all((target==='both'?['free','pro']:[target]).map(ed=>plan(root,s,ed)))
    await run(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--noEmit'],{cwd:root,windowsHide:true})
    const dest=join(root,'releases')
    await fs.mkdir(dest,{recursive:true})
    const stage=await fs.mkdtemp(join(dest,'.building-'))
    const results=[]
    try{
      for(const p of plans)results.push(await buildOne(s,p,stage))
      const previous=[]
      try{
        for(const r of results)for(const ext of ['zip','json']){
          const file=r.name+'.'+ext,path=join(dest,file)
          const old=await exists(path)?await fs.readFile(path):null
          previous.push({path,old})
          await fs.rename(join(stage,file),path)
        }
        await fs.appendFile(join(dest,'history.jsonl'),JSON.stringify({time:new Date().toISOString(),results})+'\n')
      }catch(e){
        for(const {path,old} of previous.reverse())if(old)await fs.writeFile(path,old);else await fs.unlink(path).catch(()=>{})
        throw e
      }
      return results.map(r=>({...r,path:join(dest,r.name+'.zip')}))
    }finally{
      if(stage.startsWith(join(dest,'.building-')))await fs.rm(stage,{recursive:true,force:true})
    }
  })
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    process.env.NODE_ENV='production'
    const results=await release(process.argv[2]||'both',process.argv[3])
    if(process.argv[3])console.log('BUYI_RESULTS='+JSON.stringify(results))
    else for(const r of results)console.log(r.path,r.bytes+' 字节',r.checks.join(' / '))
  }
  catch(e){console.error(e.stdout||e.stderr||e.message);process.exitCode=1}
}
