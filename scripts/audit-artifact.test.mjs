import test from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {zipSync} from 'fflate'
import {auditArtifact,auditFiles} from './audit-artifact.mjs'
const encode=s=>Buffer.from(s)
const fixture=()=>({
  'index.html':encode('<!doctype html><html><head><link rel="stylesheet" href="./app.css"><script src="./images.js" defer></script><script src="./app.js" defer></script></head><body><div id="root"></div></body></html>'),
  'images.js':encode('window.BUYI_IMAGES={};'),
  'app.js':encode('(function(){window.ready=true})()'),
  'app.css':encode('body{margin:0}')
})
test('local auditor checks both the directory and the ZIP contents',async t=>{
  const prefix=join(tmpdir(),'buyi-audit-'),dir=await fs.mkdtemp(prefix)
  t.after(async()=>{assert(dir.startsWith(prefix));await fs.rm(dir,{recursive:true,force:true})})
  const out=join(dir,'output');await fs.mkdir(out)
  const files=fixture()
  for(const [name,data] of Object.entries(files))await fs.writeFile(join(out,name),data)
  const zip=join(dir,'bundle.zip');await fs.writeFile(zip,zipSync(files))
  assert.match(await auditArtifact(out),/PASS: 4 file/)
  assert.equal(await auditArtifact(out),await auditArtifact(zip))
  await fs.writeFile(zip,zipSync({...files,'../unexpected.js':encode('window.extra=true')}))
  await assert.rejects(auditArtifact(zip),/意外路径/)
})
test('missing or additional bundle files fail validation',()=>{
  const files=fixture();delete files['images.js']
  assert.throws(()=>auditFiles(files),/必须且只能/)
  assert.throws(()=>auditFiles({...fixture(),'extra.txt':encode('extra')}),/必须且只能/)
})
test('empty files and excessive unpacked size are rejected',()=>{
  assert.throws(()=>auditFiles({...fixture(),'app.css':Buffer.alloc(0)}),/文件为空/)
  assert.throws(()=>auditFiles({...fixture(),'app.js':{byteLength:31*1024*1024}}),/30 MiB/)
})
test('inline, module, remote or reordered entry scripts are rejected',()=>{
  for(const change of [
    s=>s.replace('src="./app.js"','src="https://example.com/app.js"'),
    s=>s.replace('src="./app.js"','type="module" src="./app.js"'),
    s=>s.replace('src="./app.js" defer></script>','src="./app.js" defer>alert(1)</script>'),
    s=>s.replaceAll('./app.js','TEMP').replaceAll('./images.js','./app.js').replace('TEMP','./images.js')
  ]){
    const files=fixture();files['index.html']=encode(change(files['index.html'].toString()))
    assert.throws(()=>auditFiles(files),/内联或模块脚本/)
  }
})
test('missing stylesheet and invalid script syntax cannot pass',()=>{
  const files=fixture();files['index.html']=encode(files['index.html'].toString().replace('./app.css','./missing.css'))
  assert.throws(()=>auditFiles(files),/样式引用/)
  assert.throws(()=>auditFiles({...fixture(),'app.js':encode('function (')}),/不是有效的经典脚本/)
})
test('HTML event handlers are rejected',()=>{
  const files=fixture();files['index.html']=encode(files['index.html'].toString().replace('<body>','<body onload="alert(1)">'))
  assert.throws(()=>auditFiles(files),/事件脚本/)
})
