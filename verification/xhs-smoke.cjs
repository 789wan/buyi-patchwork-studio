const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 p.setDefaultTimeout(4500)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,350))})
 p.on('request',req=>{if(/^https?:/.test(req.url()))throw Error('Network access')})
 await p.addInitScript(()=>{
   if(location.search.includes('legacy')){
     for(const key of ['getTransform','resetTransform'])delete CanvasRenderingContext2D.prototype[key]
     for(const key of ['at','flat','flatMap','findLastIndex','toReversed','with'])delete Array.prototype[key]
     delete window.ResizeObserver;delete window.structuredClone;delete Object.fromEntries;delete Object.hasOwn;delete Promise.allSettled
     delete Blob.prototype.text;delete Blob.prototype.arrayBuffer;delete HTMLImageElement.prototype.decode
   }
   const db={},files={},calls=[]
   window.mock={db,files,calls}
   document.addEventListener('readystatechange',()=>{if(window.initialMock&&document.readyState==='interactive'){Object.assign(db,initialMock.db);Object.assign(files,initialMock.files)}})
   window.xhs={miniTool:{
    getLaunchOptions:async()=>({miniToolEnv:{buildVersion:9560000,userDataPath:'root'}}),
    getWindowInfo:async()=>({windowHeight:844,safeArea:{top:28,bottom:820},menuButtons:{capsule:{height:32,width:80,bottom:62}}}),
    getStorageInfo:async()=>({keys:Object.keys(db),usedBytes:0,limitBytes:10000000}),
    getStorage:async({key})=>({data:db[key]??''}),
    setStorage:async({key,data})=>{if(window.mock.fail)throw {errMsg:'保存失败'};JSON.parse(data);db[key]=data},
    removeStorage:async({key})=>{delete db[key]},
    getFileStorageInfo:async()=>({usedBytes:0,limitBytes:50000000,readChunkMaxBytes:45001,writeChunkMaxBytes:47000}),
    writeFile:async({filePath,data})=>{files[filePath]=atob(data)},
    appendFile:async({filePath,data})=>{files[filePath]+=atob(data)},
    readFile:async({filePath,position,length})=>{const b=files[filePath].slice(position,position+length);return {bytesRead:b.length,data:btoa(b)}},
    unlink:async({filePath})=>{delete files[filePath]},
    saveImageToPhotosAlbum:async({filePath})=>calls.push(['album',filePath.slice(0,14)]),
    share:async({type,image_resource})=>calls.push([type,image_resource.slice(0,14)]),
    postNote:async({mediaInfo})=>calls.push(['note',mediaInfo.image_resources.length])
   }}
 })
 await p.goto(pathToFileURL('dist-xhs/index.html').href+(process.env.LEGACY?'?legacy':'')+'#designer')
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const note=async text=>p.locator('.notice').filter({hasText:text}).waitFor()
 await p.locator('.upper-canvas').waitFor()
 await p.waitForTimeout(300)
 assert.ok(await p.locator('.upper-canvas').isVisible())
 if(process.env.BUYI_SHOTS)await p.screenshot({path:process.env.BUYI_SHOTS+'/buyi-xhs-check.png'})
 assert.equal(await p.locator('input[accept*="svg"],input[accept*="json"],[title="设计师"],[title="导出纸样"]').count(),0)
 await click('布片')
 await p.waitForFunction(()=>document.querySelector('svg.drawing-overlay')?.getBoundingClientRect().width<300)
 const b=await p.locator('svg.drawing-overlay').boundingBox()
 assert.ok(b.width>0 && b.height>0)
 await p.mouse.move(b.x+40,b.y+30)
 await p.mouse.down()
 for(const [x,y] of [[120,30],[120,120],[40,120],[40,30]])await p.mouse.move(b.x+x,b.y+y,{steps:10})
 await p.mouse.up()
 await p.waitForFunction(()=>Object.keys(mock.db).some(k=>k.includes('work')))
 await click('撤销')
 await p.waitForFunction(()=>document.querySelector('.canvas-footer').innerText.includes('0 片布片'))
 await click('重做')
 await p.waitForFunction(()=>document.querySelector('.canvas-footer').innerText.includes('1 片布片'))
 const cdp=await p.context().newCDPSession(p)
 const touch=async(type,xy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:xy.map(([x,y],id)=>({x,y,id}))})
 await touch('touchStart',[[150,220],[220,220]])
 await touch('touchMove',[[120,225],[250,225]])
 await touch('touchEnd',[])
 await p.waitForTimeout(150)
 console.log('pinch',await p.locator('.x-zoom').innerText())
 assert.notEqual(await p.locator('[aria-label="适配画板"]').innerText(),'100%')
 await click('适配画板')
 console.log(await p.locator('.canvas-footer').innerText(),await p.evaluate(()=>Object.keys(mock.db)))
 await click('保存作品');await note('已保存')
 await click('新建空白');await note('已新建')
 await click('我的作品');await p.locator('.work-row button').first().click()
 await note('已恢复')
 assert.match(await p.locator('.canvas-footer').innerText(),/1 片布片/)
 await p.locator('summary').click()
 await p.getByText('布片 PNG',{exact:false}).click()
 await click('保存到相册');await click('全屏分享');await click('写笔记')
 await p.waitForFunction(()=>mock.calls.length===3)
 assert.deepEqual(await p.evaluate(()=>mock.calls),[['album','data:image/png'],['image','data:image/png'],['note',1]])
 await click('关闭')
 await p.evaluate(()=>{mock.fail=true})
 await click('保存作品');await note('保存失败')
 assert.equal(await p.evaluate(()=>Object.keys(mock.files).length),1)
 await p.evaluate(()=>{mock.fail=false; xhs.miniTool.getLaunchOptions=async()=>({miniToolEnv:{buildVersion:9462004}})})
 await click('新建空白');await click('保存作品');await note('已保存')
 await click('我的作品');await p.locator('.work-row button').first().click();await note('已恢复')
 await click('灵感')
 await p.locator('#patterns-tab').click()
 assert.equal(await p.locator('.pattern-card').count(),7)
 await click('添加图案 格纹布番茄')
 await p.waitForFunction(()=>document.querySelector('.canvas-footer').innerText.includes('16 片布片')||document.querySelector('.canvas-footer').innerText.includes('笔线绣')&&!document.querySelector('.canvas-footer').innerText.includes('0 片布片 · 0'))
 await p.waitForTimeout(500)
 if(process.env.BUYI_SHOTS)await p.screenshot({path:process.env.BUYI_SHOTS+'/buyi-pattern.png'})
 await click('保存作品')
 await p.waitForFunction(()=>Object.keys(mock.db).filter(k=>!k.includes('work')).length>1)
 await click('新建空白')
 await click('我的作品');await p.locator('.work-row button').first().click();await note('已恢复')
 console.log(await p.locator('.canvas-footer').innerText())
 await click('底稿')
 await p.locator('header input[type=file]').setInputFiles('src/resources/patterns/tomato-garden.png')
 await note('底稿已锁定')
 await click('保存作品');await note('已保存')
 await click('底布');await click('布料图案')
 await p.getByLabel('底布材质图片').setInputFiles('src/resources/patterns/tomato-garden.png')
 await note('布料已导入')
 await click('保存作品');await note('已保存')
 await p.waitForFunction(()=>!document.querySelector('[aria-label="保存作品"]').disabled)
 const snapshot=await p.evaluate(()=>({db:mock.db,files:mock.files}))
 await p.addInitScript(saved=>{
   window.initialMock=saved
 },snapshot)
 await p.reload()
 await p.locator('.work-row').first().waitFor()
 await p.locator('.work-row button').first().click();await note('已恢复')
 assert.match(await p.locator('.canvas-footer').innerText(),/16 片布片/)
 await click('我的作品')
 p.once('dialog',dialog=>dialog.accept())
 await p.locator('.work-row').last().getByText('删除').click()
 await p.waitForFunction(()=>document.querySelectorAll('.work-row').length===1)
 await click('关闭')
 const keys=await p.evaluate(()=>Object.keys(mock.db).length)
 await p.evaluate(()=>{xhs.miniTool.getStorageInfo=async()=>({keys:Object.keys(mock.db),usedBytes:9999999,limitBytes:10000000})})
 await click('保存作品');await note('空间不足')
 await p.evaluate(()=>{delete window.xhs})
 await click('保存作品');await note('当前环境不支持')
 assert.equal(await p.evaluate(()=>Object.keys(mock.db).length),keys)
 assert.deepEqual(errors,[])
 console.log('PASS')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
