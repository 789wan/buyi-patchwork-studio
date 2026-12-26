import * as fs from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {Script} from 'node:vm'
import {unzipSync} from 'fflate'

// Local preflight for this project's four-file offline bundle; not a platform review.
const expected=['app.css','app.js','images.js','index.html']
const maxZip=10*1024*1024,maxUnpacked=30*1024*1024
const check=(ok,message)=>{if(!ok)throw Error(message)}
function validateNames(names){
  check(names.length===expected.length && [...names].sort().every((n,i)=>n===expected[i]),
    '发行包必须且只能包含根目录下的 index.html、app.js、images.js、app.css')
}
export function auditFiles(files){
  validateNames(Object.keys(files))
  let total=0
  for(const [name,data] of Object.entries(files)){
    check(data.byteLength>0,'文件为空：'+name)
    total+=data.byteLength
  }
  check(total<=maxUnpacked,'解压后文件超过本项目的 30 MiB 限制')
  const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data)
  const html=decode(files['index.html'])
  check(/<!doctype html>/i.test(html) && /id=["']root["']/.test(html),'入口缺少 HTML 文档或 root 挂载点')
  const attr=(text,name)=>new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(["\x27])([^"\x27]*)\\1','i').exec(text)?.[2]
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
  check(scripts.length===2 && scripts.every((m,i)=>attr(m[1],'src')===(i?'./app.js':'./images.js') && !m[2].trim() && !attr(m[1],'type')),
    '入口必须按顺序引用 images.js、app.js，且不得含内联或模块脚本')
  const links=[...html.matchAll(/<link\b([^>]*)>/gi)]
  check(links.length===1 && attr(links[0][1],'rel')==='stylesheet' && attr(links[0][1],'href')==='./app.css','入口样式引用必须为 ./app.css')
  check(!/\son\w+\s*=|<base\b|<iframe\b/i.test(html),'入口含事件脚本、base 或 iframe')
  for(const name of ['images.js','app.js']){
    try{new Script(decode(files[name]),{filename:name})}
    catch(e){throw Error(name+' 不是有效的经典脚本：'+e.message)}
  }
  decode(files['app.css'])
  return 'PASS: 4 file(s), 0 warning(s) — project-local structure, references and script syntax'
}
export async function auditArtifact(file){
  const stat=await fs.lstat(file)
  check(!stat.isSymbolicLink(),'校验目标不能是符号链接')
  if(stat.isDirectory()){
    const entries=await fs.readdir(file,{withFileTypes:true})
    validateNames(entries.map(e=>e.name))
    const files={}
    let total=0
    for(const entry of entries){
      check(entry.isFile(),'发行目录只允许普通文件：'+entry.name)
      const full=resolve(file,entry.name),info=await fs.stat(full)
      total+=info.size
      check(total<=maxUnpacked,'解压后文件超过本项目的 30 MiB 限制')
      files[entry.name]=await fs.readFile(full)
    }
    return auditFiles(files)
  }
  check(stat.isFile() && /\.zip$/i.test(file),'请选择发行目录或 ZIP 文件')
  check(stat.size<=maxZip,'ZIP 超过本项目的 10 MiB 限制')
  const zip=await fs.readFile(file)
  let total=0
  const names=[]
  const files=unzipSync(zip,{filter(entry){
    check(expected.includes(entry.name),'ZIP 含意外路径：'+entry.name)
    check(!names.includes(entry.name),'ZIP 含重复路径：'+entry.name)
    names.push(entry.name)
    total+=entry.originalSize
    check(total<=maxUnpacked,'解压后文件超过本项目的 30 MiB 限制')
    return true
  }})
  validateNames(names)
  return auditFiles(files)
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    check(process.argv.length===3,'用法：node '+fileURLToPath(import.meta.url)+' <发行目录或 ZIP>')
    console.log(await auditArtifact(resolve(process.argv[2])))
  }catch(e){console.error('校验未通过：'+e.message);process.exitCode=1}
}
