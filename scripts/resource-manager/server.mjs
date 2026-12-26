import {inventory} from '../editions.mjs'
import {editLibrary} from '../release.mjs'
import http from 'node:http'
import * as fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import {promisify} from 'node:util'
import { createServer as createViteServer } from 'vite'
import { catalog, createPublisher, MAX_BATCH_BYTES } from './core.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url)), token=randomBytes(24).toString('hex')
const publisher=createPublisher(root)
const recovered=await publisher.recover()
const vite=await createViteServer({root,appType:'custom',server:{middlewareMode:true,hmr:false,watch:null},logLevel:'error'})
let packing=false
let job=null,origin='',closing=false
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
const body=async req=>{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>MAX_BATCH_BYTES)throw Error('本批文件总量超过 64 MB，请分批导入。');chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
async function shutdown(){
  if(closing)return
  closing=true
  if(job?.state==='running'){job.controller.abort();await job.done}
  await vite.close();server.close();process.exitCode=0
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  if(origin && req.headers.host !== new URL(origin).host){json(res,403,{error:'请从工具自动打开的本机地址操作。'});return}
  const url=new URL(req.url,origin||'http://127.0.0.1')
  try{
    if(url.pathname.startsWith('/api/')){
      if(req.headers['x-buyi-token']!==token || req.headers.origin && req.headers.origin!==origin){json(res,403,{error:'请从双击工具后打开的页面操作。'});return}
      if(req.method==='GET'&&url.pathname==='/api/editions'){
        const {config,fabrics,items,stitchNames,revision}=await inventory(root)
        json(res,200,{config,fabrics,items:items.filter(i=>!i.letter),stitchNames,revision});return
      }
      if(req.method==='POST'&&url.pathname==='/api/editions'){
        const input=await body(req)
        if(packing||publisher.busy)throw Error('正在处理资源，请稍后再试。')
        packing=true
        try{
          if(input.refreshLocal===true){
            const result=await publisher.refresh((await catalog(root)).revision)
            json(res,200,{results:[],backup:result.backup});return
          }
          await editLibrary(input)
          const revision=(await inventory(root)).revision
          // The local Vite server runs development JSX. Build production in a fresh process.
          let results=[]
          if(input.target){
            if(!['free','pro','both'].includes(input.target))throw Error('请选择打包版本。')
            const {stdout}=await promisify(execFile)(process.execPath,['scripts/release.mjs',input.target,revision],{
              cwd:root,windowsHide:true,env:{...process.env,NODE_ENV:'production'}
            })
            results=JSON.parse(stdout.split('BUYI_RESULTS=').at(-1))
          }
          json(res,200,{results})
        }catch(e){json(res,400,{error:e.stderr||e.stdout||e.message})}
        finally{packing=false}
        return
      }
      if(req.method==='GET'&&url.pathname==='/api/catalog'){
        const current=await catalog(root);json(res,200,{...current,managed:undefined,root,recovered,busy:publisher.busy});return
      }
      if(req.method==='GET'&&url.pathname==='/api/job'){json(res,200,job?{state:job.state,messages:job.messages,result:job.result,error:job.error}:null);return}
      if(req.method==='POST'&&url.pathname==='/api/publish'){
        if(packing||job?.state==='running'){json(res,409,{error:'正在更新，请等待完成。'});return}
        const input=await body(req)
        if(packing||job?.state==='running'){json(res,409,{error:'正在更新，请等待完成。'});return}
        const current={state:'running',messages:[],result:null,error:null,controller:new AbortController()};job=current
        const log=message=>{current.messages.push(String(message).trim());if(current.messages.length>160)current.messages.shift()}
        current.done=publisher.publish(input,log,current.controller.signal).then(result=>{current.state='success';current.result=result},error=>{current.state='error';current.error=error.message})
        json(res,202,{started:true});return
      }
      if(req.method==='POST'&&url.pathname==='/api/open'){
        if(process.platform!=='win32'){json(res,400,{error:'请打开项目文件夹中的 patchwork-studio.html。'});return}
        execFile('rundll32.exe',['url.dll,FileProtocolHandler',pathToFileURL(path.join(root,'patchwork-studio.html')).href],{windowsHide:true},error=>json(res,error?400:200,error?{error:'无法自动打开，请使用「打开项目文件夹」后双击 patchwork-studio.html。'}:{opened:true}));return
      }
      if(req.method==='POST'&&url.pathname==='/api/folder'){
        if(process.platform==='win32')execFile('explorer.exe',[root],{windowsHide:true},()=>{})
        json(res,200,{path:root});return
      }
      if(req.method==='POST'&&url.pathname==='/api/shutdown'){
        if(packing||publisher.busy){json(res,409,{error:'正在更新，请等待完成后关闭。'});return}
        json(res,200,{closed:true});setTimeout(()=>void shutdown(),100);return
      }
      json(res,404,{error:'没有这项操作。'});return
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){json(res,405,{error:'不支持这项操作。'});return}
    if(url.pathname==='/'){
      if(url.searchParams.get('token')!==token){res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'});res.end('请双击项目中的「资源入库工具.cmd」重新打开。');return}
      const html=await fs.readFile(new URL('./index.html',import.meta.url),'utf8')
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});res.end(html);return
    }
    if(['/app/patchwork-studio.html','/app/designer-studio.html'].includes(url.pathname)){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(await fs.readFile(path.join(root,path.basename(url.pathname))));return
    }
    vite.middlewares(req,res,()=>{res.writeHead(404);res.end('Not found')})
  }catch(error){json(res,400,{error:error.message})}
})
server.on('error',error=>{console.error('工具启动失败：'+error.message);process.exitCode=1;void vite.close()})
server.listen(0,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port
  const address=origin+'/?token='+token
  console.log('资源入库工具已启动。仅在本机运行。')
  console.log(address)
  console.log('请保留此窗口；操作完成后点击页面中的「关闭工具」。')
  if(process.argv.includes('--open')&&process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler',address],{windowsHide:true},error=>{if(error)console.log('请复制上面的网址到浏览器打开。')})
})
process.on('SIGINT',()=>void shutdown());process.on('SIGTERM',()=>void shutdown())
