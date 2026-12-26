import { build } from 'vite'
import { readFile,writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

import {editionPlugin,inventory,upgradePreview} from './editions.mjs'
import {pathToFileURL} from 'node:url'

export async function buildXhs(outDir,plan){
if(plan)plan={...plan,upgradeCatalog:await upgradePreview(resolve('.'),await inventory(resolve('.')),plan)}
const defines={
  'process.env.NODE_ENV':'"production"',
  'import.meta.env.BUYI_FREE':JSON.stringify(plan?.edition==='free'),
  'import.meta.env.BUYI_EDITION':JSON.stringify(plan?.edition??'dev'),
  'import.meta.env.BUYI_STITCHES':JSON.stringify(plan?.stitches??null),
  'import.meta.env.BUYI_TARGET':JSON.stringify(plan?.target??'')
}
// Keep byte-identical textures and cover images only once. The designer sources stay untouched.
const images = new Map()
function imageRef(uri){
  const key=createHash('sha256').update(uri).digest('hex')
  images.set(key,uri)
  return 'window.BUYI_IMAGES['+JSON.stringify(key)+']'
}
const imageLibrary={
  name:'buyi-image-library',enforce:'pre',
  async load(id){
    if(!id.includes('/src/resources/'))return
    const [file,query]=id.split('?')
    if(query==='inline' && file.endsWith('.png')){
      return 'export default '+imageRef('data:image/png;base64,'+(await readFile(file)).toString('base64'))
    }
    if(query!=='raw'||!file.endsWith('.json'))return
    const text=JSON.stringify(JSON.parse(await readFile(file,'utf8')))
    const parts=text.split(/(data:image\/[a-zA-Z]+;base64,[A-Za-z0-9+/=]+)/g)
    return 'export default ['+parts.map((p,i)=>i%2?imageRef(p):JSON.stringify(p)).join(',')+"].join('')"
  }
}
await build({
  configFile:false,define:defines, mode:'xhs', base:'./',
  // Only the browser branches are applicable inside an offline WebView.
  plugins:[plan && editionPlugin(plan),imageLibrary,{name:'buyi-browser-only',enforce:'pre',transform(code,id){
    if(id.endsWith('/core-js/internals/get-built-in-node-module.js')) return 'module.exports = function () {}'
    if(id.endsWith('/core-js/internals/global-this.js')) return 'module.exports = window'
    if(id.endsWith('/resize-observer-polyfill/dist/ResizeObserver.es.js'))
      return code.replace("Function('return this')()", 'window')
  }}],
  build:{outDir, target:['chrome61','es2017'], cssTarget:'chrome61', modulePreload:false,
    lib:{entry:resolve('src/xhs/main.ts'),name:'Buyi',formats:['iife'],fileName:()=> 'app.js',cssFileName:'app'},
    sourcemap:false, minify:true
  }
})
const table=Object.fromEntries([...images].sort(([a],[b])=>a.localeCompare(b)))
await writeFile(resolve(outDir,'images.js'),'window.BUYI_IMAGES='+JSON.stringify(table)+';')
// Retain the package licenses without adding another HTML entry or a disallowed .txt.
const licenses = await Promise.all(['react','react-dom','scheduler','fabric','core-js','resize-observer-polyfill'].map(async name=>{
  const dir=resolve('node_modules',name)
  const {version}=JSON.parse(await readFile(resolve(dir,'package.json'),'utf8'))
  return name+' '+version+'\n'+await readFile(resolve(dir,'LICENSE'),'utf8')
}))
licenses.push(await readFile('licenses/clipper-lib.txt','utf8'))
const notices=licenses.join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const html=(await readFile('src/xhs/index.html','utf8')).replace('布间 · 拼布工作台',plan?'布间 '+(plan.edition==='pro'?'Pro':'Free')+' · '+plan.meta.version:'布间 · 拼布工作台')
await writeFile(resolve(outDir,'index.html'),html.replace('</body>',()=>'<template id="software-notices">'+notices+'</template></body>'))
console.log('独立图像数量',images.size)

const js=await readFile(resolve(outDir,'app.js'),'utf8')
if(/\b(?:Function|eval|fetch|XMLHttpRequest)\s*\(|process\.env|jsxDEV|#designer|localStorage|\.download\s*=/.test(js))
  throw Error('小工具产物含不可用代码或设计师入口，请检查依赖。')

if(plan?.edition==='free' && /底稿图片不能超过|布料图片不能超过|导入底稿|导入参考底稿|导入拼布材质|导入底布材质|createImageBitmap/.test(js))
  throw Error('免费包中检测到图片导入模块')
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  await buildXhs(resolve('dist-xhs'))
