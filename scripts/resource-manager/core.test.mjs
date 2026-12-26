import test from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { catalog, createPublisher, planBatch, validatePackage, inside } from './core.mjs'
const source=fileURLToPath(new URL('../../',import.meta.url))
const original=JSON.parse(await fs.readFile(path.join(source,'src/resources/packages/shouzhuo-swallow.buyi-resource.json'),'utf8'))
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'buyi-resource-test-'))
 t.after(async()=>{const absolute=path.resolve(root);if(path.dirname(absolute)!==path.resolve(os.tmpdir())||!path.basename(absolute).startsWith('buyi-resource-test-'))throw Error('Unsafe cleanup');await fs.rm(absolute,{recursive:true,force:true})})
 await fs.mkdir(path.join(root,'src/resources/packages'),{recursive:true});await fs.mkdir(path.join(root,'dist'))
 await fs.copyFile(path.join(source,'src/resources/manifest.ts'),path.join(root,'src/resources/manifest.ts'))
 await fs.copyFile(path.join(source,'src/resources/packages/shouzhuo-swallow.buyi-resource.json'),path.join(root,'src/resources/packages/shouzhuo-swallow.buyi-resource.json'))
 await fs.writeFile(path.join(root,'src/resources/managed.json'),'[]\n')
 for(const file of ['patchwork-studio.html','designer-studio.html','dist/index.html'])await fs.writeFile(path.join(root,file),'old-'+file)
 return root
}
const pkg=(id,name,type='element')=>({...structuredClone(original),id,name,type})
const row=(pack,extra={})=>({pack,name:pack.name,type:pack.type,categoryId:'animals',targetId:'',...extra})
async function fakeBuild(_root,stage){
 for(const file of ['index.html','patchwork-studio.html','designer-studio.html','THIRD_PARTY_NOTICES.txt'])await fs.writeFile(path.join(stage,file),'built-'+file)
 await fs.mkdir(path.join(stage,'assets'));await fs.writeFile(path.join(stage,'assets/new.js'),'new build')
}
test('reads original resources and identifies package origin without changing old samples',async t=>{
 const root=await fixture(t),c=await catalog(root)
 assert.equal(c.items.find(r=>r.id==='shouzhuo-swallow').sourceId,original.id)
 assert.equal(c.items.find(r=>r.id==='leaf').replaceable,false)
 assert.equal(c.categories.some(c=>c.id==='all'),false)
 assert.equal(c.items.filter(r=>r.id==='shouzhuo-swallow').length,1)
})
test('mixed batch, duplicate identity, name conflict, protected target and invalid dependencies',async t=>{
 const root=await fixture(t),c=await catalog(root),a=pkg('new-a','新燕子'),b=pkg('new-b','燕子案例','pattern')
 const plan=planBatch(c,[row(a),row(b)])
 assert.deepEqual(plan.map(p=>p.entry.type),['element','pattern'])
 assert.deepEqual(plan[0].pack.template.project,original.template.project)
 assert.throws(()=>planBatch(c,[row(a),row(a)]),/重复/)
 assert.throws(()=>planBatch(c,[row({...a,name:'燕子'})]),/同名/)
 assert.throws(()=>planBatch(c,[row(a,{targetId:'leaf'})]),/旧版样例/)
 assert.throws(()=>planBatch(c,[row(a,{categoryId:'not-a-category'})]),/分类/)
 const bad=structuredClone(a);bad.template.project.layers[0].fabric.textileId='missing'
 assert.throws(()=>validatePackage(bad),/依赖/)
 assert.throws(()=>validatePackage({...a,thumbnail:'https://example.test/tracker.png'}),/内嵌/)
 assert.throws(()=>validatePackage({...a,version:9}),/资源包/)
 assert.throws(()=>inside(root,'../outside'),/路径/)
})
test('failed build restores original index/assets and leaves both released applications intact',async t=>{
 const root=await fixture(t),before=await fs.readFile(path.join(root,'src/resources/managed.json'),'utf8'),c=await catalog(root)
 const p=createPublisher(root,{build:async()=>{throw Error('deliberate build failure')}})
 await assert.rejects(p.publish({revision:c.revision,rows:[row(pkg('failed','失败样本'))]}),/已恢复/)
 assert.equal(await fs.readFile(path.join(root,'src/resources/managed.json'),'utf8'),before)
 assert.equal(await fs.readFile(path.join(root,'patchwork-studio.html'),'utf8'),'old-patchwork-studio.html')
 assert.equal(await fs.readFile(path.join(root,'designer-studio.html'),'utf8'),'old-designer-studio.html')
 assert.deepEqual((await fs.readdir(path.join(root,'src/resources/packages'))).filter(f=>f.startsWith('managed-')),[])
 await assert.rejects(fs.stat(path.join(root,'.resource-tool/active.json')),/ENOENT/)
})
test('successful mixed batch publishes both variants; update keeps one entry and preserves vector data',async t=>{
 const root=await fixture(t),c=await catalog(root),p=createPublisher(root,{build:fakeBuild})
 const a=pkg('new-a','新燕子'),b=pkg('new-b','燕子图案','pattern')
 const result=await p.publish({revision:c.revision,rows:[row(a),row(b)]})
 assert.equal(result.count,2)
 let current=await catalog(root);assert.equal(current.managed.length,2)
 assert.equal(await fs.readFile(path.join(root,'patchwork-studio.html'),'utf8'),'built-patchwork-studio.html')
 assert.equal(await fs.readFile(path.join(root,'designer-studio.html'),'utf8'),'built-designer-studio.html')
 assert.equal(await fs.readFile(path.join(root,'dist/assets/new.js'),'utf8'),'new build')
 const target=current.items.find(i=>i.sourceId==='new-a')
 await p.publish({revision:current.revision,rows:[row(a,{targetId:target.id,name:'更新后的燕子',categoryId:'decorations'})]})
 current=await catalog(root);assert.equal(current.managed.length,2)
 const entry=current.managed.find(i=>i.id===target.id),pack=JSON.parse(await fs.readFile(path.join(root,'src/resources',entry.dataPath),'utf8'))
 assert.equal(entry.name,'更新后的燕子');assert.equal(pack.template.categoryId,'decorations')
 assert.deepEqual(pack.template.project,original.template.project)
 await assert.rejects(p.publish({revision:c.revision,rows:[row(pkg('stale','旧页面'))]}),/已发生变化/)
})
test('manual swallow is updated through the managed index without duplicate IDs or changing its source file',async t=>{
 const root=await fixture(t),c=await catalog(root),p=createPublisher(root,{build:fakeBuild})
 await p.publish({revision:c.revision,rows:[row(original,{targetId:'shouzhuo-swallow'})]})
 const after=await catalog(root)
 assert.equal(after.items.filter(r=>r.id==='shouzhuo-swallow').length,1)
 assert.equal(after.managed.length,1)
 assert.equal(after.items.length,c.items.length)
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(root,'src/resources/packages/shouzhuo-swallow.buyi-resource.json'),'utf8')),original)
})
test('two processes cannot publish concurrently or recover an active transaction',async t=>{
 const root=await fixture(t),c=await catalog(root);let enter,release
 const started=new Promise(r=>enter=r),gate=new Promise(r=>release=r)
 const first=createPublisher(root,{build:async(...args)=>{enter();await gate;await fakeBuild(...args)}}),second=createPublisher(root,{build:fakeBuild})
 const active=first.publish({revision:c.revision,rows:[row(pkg('lock-a','独占更新'))]})
 await started
 assert.equal(await second.recover(),false)
 await assert.rejects(second.publish({revision:c.revision,rows:[row(pkg('lock-b','另一次更新'))]}),/另一个入库工具/)
 release();await active
 assert.equal((await catalog(root)).managed.length,1)
})
test('startup recovers source and partially replaced release files after an interrupted process',async t=>{
 const root=await fixture(t),id='123456-deadbeef',base=path.join(root,'.resource-backups',id,'files')
 const entries=['src/resources/managed.json','patchwork-studio.html','designer-studio.html','dist/index.html']
 for(const relative of entries){const dest=path.join(base,relative);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.copyFile(path.join(root,relative),dest);await fs.writeFile(path.join(root,relative),'interrupted')}
 await fs.mkdir(path.join(root,'.resource-tool'),{recursive:true})
 const journal={version:1,id,root:path.resolve(root),files:entries.map(relative=>({relative,existed:true}))}
 await fs.writeFile(path.join(root,'.resource-tool/active.json'),JSON.stringify(journal))
 const child=spawn(process.execPath,['-e','process.exit(0)'],{windowsHide:true});await once(child,'exit')
 await fs.writeFile(path.join(root,'.resource-tool/update.lock'),JSON.stringify({pid:child.pid}))
 const p=createPublisher(root,{build:fakeBuild});assert.equal(await p.recover(),true)
 assert.equal(await fs.readFile(path.join(root,'src/resources/managed.json'),'utf8'),'[]\n')
 assert.equal(await fs.readFile(path.join(root,'patchwork-studio.html'),'utf8'),'old-patchwork-studio.html')
 assert.equal(await fs.readFile(path.join(root,'dist/index.html'),'utf8'),'old-dist/index.html')
 assert.equal(await p.recover(),false)
})

test('Windows launcher locates the existing runtime when Node is absent from PATH',{skip:process.platform!=='win32'},async()=>{
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>key.toLowerCase()!=='path'));env.PATH=path.join(process.env.SystemRoot,'System32')
 const result=await new Promise((resolve,reject)=>{
  const child=spawn(path.join(process.env.SystemRoot,'System32/cmd.exe'),['/d','/c','call','资源入库工具.cmd','--check'],{cwd:source,env,windowsHide:true,stdio:['ignore','pipe','pipe']})
  let stdout='',stderr='';child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d);child.once('error',reject);child.once('close',code=>resolve({code,stdout,stderr}))
 })
 assert.equal(result.code,0,result.stdout+result.stderr);assert.match(result.stdout,/v\d+\./)
})
