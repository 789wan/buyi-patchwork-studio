import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {inventory,plan,upgradePreview} from './editions.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const baseline=await inventory(root)
test('two releases keep 26 letters and isolate the 30+3 selection',async()=>{
  for(const name of ['free','pro']){
    const p=await plan(root,baseline,name)
    assert.equal(p.entries.filter(x=>x.letter).length,26)
    assert.equal(p.entries.filter(x=>!x.letter).length,name==='free'?33:baseline.items.filter(x=>!x.letter).length)
    assert(!p.entries.some(i=>i.id.startsWith('shouzhuo-study-')))
  }
})
test('new assets do not enter Free automatically',async()=>{
  const state=structuredClone(baseline)
  state.items.push({id:'new-pro',type:'element',name:'新增'})
  assert(!(await plan(root,state,'free')).entries.some(i=>i.id==='new-pro'))
})
test('incomplete selections and duplicated IDs cannot ship',async()=>{
  const s=structuredClone(baseline)
  s.config.elements.pop()
  await assert.rejects(plan(root,s,'free'),/30 项/)
  s.config.elements.push(s.config.elements[0])
  await assert.rejects(plan(root,s,'free'),/重复/)
  await plan(root,s,'pro')
})
test('a Pro-only stitch blocks accidental Free placement',async()=>{
  const s=structuredClone(baseline)
  s.config.stitches=['running','back']
  s.config.textiles=s.fabrics.map(t=>t.id)
  s.config.elements=s.items.filter(i=>i.type==='element'&&!i.letter&&i.name!=='燕子').slice(0,29).map(r=>r.id)
  s.config.elements.push('resource-eb655a270c9a5119')
  await assert.rejects(plan(root,s,'free'),/链式绣/)
})
test('cross-tool entry rejects missing and shared app IDs',async()=>{
  const s=structuredClone(baseline)
  s.config.upgrade=true;s.config.pro.appId='';s.config.free.appId=''
  await assert.rejects(plan(root,s,'free'),/appId/)
  s.config.pro.appId=s.config.free.appId='same'
  await assert.rejects(plan(root,s,'free'),/相同/)
})

test('Free previews contain only names and raster covers, never editable Pro designs',async()=>{
  const p=await plan(root,baseline,'free'),preview=await upgradePreview(root,baseline,p)
  const excluded=baseline.items.filter(r=>!r.letter&&!p.entries.some(e=>e.id===r.id))
  assert.deepEqual(preview.previews.map(r=>r.id),excluded.map(r=>r.id))
  for(const r of preview.previews){
    assert.deepEqual(Object.keys(r).sort(),['categoryId','cover','id','name','type'])
    assert(r.cover===''||/^data:image\/(png|jpeg|webp);base64,/.test(r.cover))
  }
  assert.equal(preview.totals.stitches,7)
  assert(!JSON.stringify(preview).includes('dataPath'))
  assert(!JSON.stringify(preview).includes('buyi-resource'))
  const pro=await plan(root,baseline,'pro')
  assert.equal((await upgradePreview(root,baseline,pro)).previews.length,0)
})
test('new Pro content automatically receives a Free teaser without shipping its SVG',async()=>{
  const state=structuredClone(baseline)
  state.items.push({id:'new-preview',name:'新案例',type:'element',categoryId:'basic',thumbnailPath:'./elements/private.svg',dataPath:'./elements/private.svg'})
  const p=await plan(root,state,'free'),preview=await upgradePreview(root,state,p)
  const teaser=preview.previews.find(r=>r.id==='new-preview')
  assert(teaser)
  assert.equal(teaser.cover,'')
  assert(!p.entries.some(r=>r.id==='new-preview'))
  assert.equal(preview.totals.elements,baseline.items.filter(r=>r.type==='element'&&!r.letter).length+1)
})
