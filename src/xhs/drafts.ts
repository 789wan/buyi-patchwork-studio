import {call,environment,has} from './bridge'
import {newId,type Project} from '../editor/model'
import {projectBlob,readProject} from '../io/project'

type RecordV1={v:1;id:string;rev:string;updated:number;layers:number;parts:number;size:number;file:boolean}
const prefix='buyi.v1.'
const keyOf=(id:string)=>prefix+'work.'+id
const chunk=(r:RecordV1,i:number)=>prefix+r.rev+'.'+i
const path=(root:string|undefined,r:RecordV1)=>{
  if(!root) throw Error('无法访问作品文件，请更新小红书。')
  return root+'/buyi-'+r.rev+'.json'
}
async function storage(){
  const env=await environment()
  if(env.version<9460 || !['getStorage','setStorage','removeStorage','getStorageInfo'].every(has))
    throw Error('无法使用作品存储，当前仅可临时编辑。')
  const info=await call('getStorageInfo')
  if(!Array.isArray(info.keys)) throw Error('无法读取作品目录。')
  const files=env.version>=9490 && env.root && ['writeFile','appendFile','readFile','unlink','getFileStorageInfo'].every(has)
  return {info,root:files ? env.root : undefined}
}
async function record(key:string):Promise<RecordV1>{
  const {data}=await call('getStorage',{key})
  if(!data) throw Error('作品索引缺失，已保留当前画板。')
  const r=JSON.parse(data)
  if(r?.v!==1 || keyOf(r.id)!==key || !/^[a-z0-9-]+$/.test(r.id) || !/^[a-z0-9-]+$/.test(r.rev)
    || !Number.isInteger(r.parts) || r.parts<0 || r.parts>512 || typeof r.file!=='boolean'
    || !Number.isSafeInteger(r.size) || r.size<1 || r.size>41000000) throw Error('作品索引损坏或版本不支持。')
  return r
}
export async function list(){
  const {info}=await storage()
  const works:RecordV1[]=[]
  let damaged=0
  for(const key of info.keys.filter(k=>k.startsWith(prefix+'work.'))){
    try {works.push(await record(key))}catch{damaged++}
  }
  return {works:works.sort((a,b)=>b.updated-a.updated),damaged}
}
async function readBlob(r:RecordV1,root?:string){
  const pieces:BlobPart[]=[]
  if(r.file){
    const filePath=path(root,r)
    const {readChunkMaxBytes}=await call('getFileStorageInfo')
    let position=0
    while(position<r.size){
      const length=Math.min(r.size-position,readChunkMaxBytes)
      if(!(length>0)) throw Error('无法获取读取容量。')
      const {data,bytesRead}=await call('readFile',{filePath,encoding:'base64',position,length})
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      if(!bytesRead || bytes.length!==bytesRead || bytesRead>length) throw Error('作品文件不完整。')
      pieces.push(bytes)
      position+=bytesRead
    }
  }else{
    for(let i=0;i<r.parts;i++){
      const part=JSON.parse((await call('getStorage',{key:chunk(r,i)})).data)
      if(typeof part!=='string') throw Error('草稿分片丢失。')
      pieces.push(part)
    }
  }
  const blob=new File(pieces,'buyi.json',{type:'application/json'})
  if(blob.size!==r.size) throw Error('作品长度不符，已保留当前画板。')
  return blob
}
export async function openWork(id:string){
  const {root}=await storage()
  return readProject(await readBlob(await record(keyOf(id)),root))
}
async function cleanup(r:RecordV1,root?:string){
  if(r.file) await call('unlink',{filePath:path(root,r)})
  else for(let i=0;i<r.parts;i++) await call('removeStorage',{key:chunk(r,i)})
}
export async function removeWork(id:string){
  const {root}=await storage()
  const r=await record(keyOf(id))
  if(r.file) path(root,r)
  await call('removeStorage',{key:keyOf(id)})
  await cleanup(r,root)
}
export async function storeWork(id:string,project:Project){
  const blob=projectBlob(project)
  const {root,info}=await storage()
  const key=keyOf(id)
  const previous=info.keys.includes(key) ? await record(key) : undefined
  if(previous?.file && !root) throw Error('此作品需文件系统支持，请更新小红书。')
  const r:RecordV1={v:1,id,rev:newId(),updated:Date.now(),layers:project.layers.length,parts:0,size:blob.size,file:!!root}
  const space=Error('空间不足，未保存。请在作品列表清理旧稿后重试。')
  if(info.limitBytes-info.usedBytes < 512+(root?0:blob.size)) throw space
  const data=await blob.text()
  try {
    if(root){
      const filePath=path(root,r)
      const quota=await call('getFileStorageInfo')
      if(quota.limitBytes-quota.usedBytes<blob.size) throw space
      const step=Math.min(384*1024,Math.floor(quota.writeChunkMaxBytes/4)*3)
      if(!(step>0)) throw Error('无法获取写入容量。')
      for(let pos=0;pos<blob.size;pos+=step){
        const bytes=new Uint8Array(await blob.slice(pos,pos+step).arrayBuffer())
        let raw=''
        for(let i=0;i<bytes.length;i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
        await call(pos?'appendFile':'writeFile',{filePath,encoding:'base64',data:btoa(raw)})
        r.parts=1
      }
    }else{
      // Bound the JSON-encoded byte size even for non-ASCII text. Never split a surrogate pair.
      for(let start=0;start<data.length;){
        let end=Math.min(start+200000,data.length)
        if(end<data.length && /[\uD800-\uDBFF]/.test(data[end-1]))end--
        await call('setStorage',{key:chunk(r,r.parts),data:JSON.stringify(data.slice(start,end))})
        r.parts++
        start=end
      }
    }
    if(await (await readBlob(r,root)).text()!==data)throw Error('草稿写入校验失败。')
  }catch(error){
    if(r.parts) await cleanup(r,root).catch(()=>{})
    throw error
  }
  // A dropped reply does not prove that the pointer write failed. Never erase a live revision.
  try {await call('setStorage',{key,data:JSON.stringify(r)})}
  catch(error){
    const live=await record(key).catch(()=>undefined)
    if(live?.rev!==r.rev){
      if(live)await cleanup(r,root).catch(()=>{})
      throw error
    }
  }
  if(previous) await cleanup(previous,root).catch(()=>{})
}
