import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {join,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url)),dir=resolve(process.argv[2])
if(!dir.startsWith(join(root,'.resource-tool')+sep))throw Error('Preview must be inside .resource-tool')
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1')
  if(url.pathname==='/mock-mini-tool.js'){res.setHeader('Content-Type','text/javascript');res.end(await readFile(join(root,'verification/upgrade-mock.js')));return}
  const m=/^\/(free|pro|configured)\/(index\.html|app\.js|images\.js|app\.css)$/.exec(url.pathname)
  if(!m){res.writeHead(404);res.end();return}
  let bytes=await readFile(join(dir,m[1],m[2]))
  if(m[2]==='index.html')bytes=Buffer.from(bytes.toString().replace('<head>','<head><script src="/mock-mini-tool.js'+url.search+'"></script>'))
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type',m[2].endsWith('.html')?'text/html; charset=utf-8':m[2].endsWith('.css')?'text/css':'text/javascript')
  res.end(bytes)
 }catch(e){res.writeHead(500);res.end(e.message)}
})
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
