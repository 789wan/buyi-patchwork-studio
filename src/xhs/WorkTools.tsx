import {UpgradeEntry,useUpgrade} from './Upgrade'
import {createPortal} from 'react-dom'
import {useEffect,useRef,useState} from 'react'
import {Tool} from '../app/Controls'
import {newId,type Project} from '../editor/model'
import {renderPng,readProject} from '../io/project'
import {environment,has,layout,media,type MediaAction} from './bridge'
import {list,openWork,removeWork,storeWork} from './drafts'

type Props={
  project:Project; live:Project; tiles:Parameters<typeof renderPng>[1]
  restore:(work?:Awaited<ReturnType<typeof readProject>>)=>void
  notify:(message:string,error?:boolean)=>void
  commit:()=>void
}
type Gallery=Awaited<ReturnType<typeof list>>
export function WorkTools({project,live,tiles,restore,notify,commit}:Props){
  const {beforeNavigate}=useUpgrade()
  const saveForUpgrade=useRef<()=>Promise<void>>(async()=>{})
  const [gallery,setGallery]=useState<Gallery>()
  const [image,setImage]=useState<Blob>()
  const [preview,setPreview]=useState('')
  const [share,setShare]=useState(false)
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [initialId]=useState(newId)
  const active=useRef(initialId)
  const saved=useRef(project)
  const latest=useRef(live)
  latest.current=live
  const queue=useRef(Promise.resolve())
  const lock=useRef(false)
  const menu=useRef<HTMLDetailsElement>(null)
  const report=(e:unknown)=>notify(e instanceof Error?e.message:'操作失败，请重试。',true)
  async function run(task:()=>Promise<void>){
    if(lock.current)return
    lock.current=true
    setBusy(true)
    try {await task()}catch(e){report(e)}finally{lock.current=false;setBusy(false)}
  }
  function persist(value:Project,force=false){
    const id=active.current
    const next=queue.current.then(async()=>{
      if(id!==active.current || (!force && value===saved.current))return
      try{
        await storeWork(id,value)
        if(id===active.current){saved.current=value;setStatus('')}
      }catch(e){setStatus('未保存');throw e}
    })
    queue.current=next.catch(()=>{})
    return next
  }
  saveForUpgrade.current=async()=>{commit();await persist(latest.current,true)}
  useEffect(()=>beforeNavigate(()=>saveForUpgrade.current()),[beforeNavigate])
  useEffect(()=>{
    const resize=()=>{void layout().catch(()=>{})}
    resize()
    window.addEventListener('resize',resize)
    void environment().then(({version})=>setShare(version>=9530 && has('share'))).catch(()=>{})
    void list().then(result=>{
      if((result.works.length || result.damaged) && latest.current===saved.current)setGallery(result)
    }).catch(()=>{setStatus('临时编辑');notify('暂时无法访问作品存储，退出前请先保存图片。',true)})
    return ()=>window.removeEventListener('resize',resize)
  },[])
  useEffect(()=>{
    if(project===saved.current || gallery)return
    const flush=()=>{void persist(project).catch(report)}
    const hidden=()=>{if(document.hidden)flush()}
    const timer=setTimeout(flush,900)
    document.addEventListener('visibilitychange',hidden)
    window.addEventListener('pagehide',flush)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',flush)}
  },[project,gallery])
  async function switchWork(id?:string){
    const before=latest.current
    commit()
    try {await persist(before)}catch(e){
      if(!confirm('当前作品未能保存，继续将丢失本次修改。仍要继续吗？')) throw e
    }
    const work=id?await openWork(id):undefined
    if(latest.current!==before)throw Error('画板已变化，请重新选择。')
    active.current=id??newId()
    const value=work?.project??initial.current
    saved.current=value
    setStatus('')
    restore(work)
    setGallery(undefined)
    notify(work?'作品已恢复':'已新建画板')
  }
  const initial=useRef(project)
  async function showImage(desk:boolean){
    if(menu.current)menu.current.open=false
    const blob=await renderPng(live,tiles,desk)
    setPreview(await media(blob,'preview')||'')
    setImage(blob)
  }
  function send(action:MediaAction){
    if(image)void run(async()=>{
      await media(image,action)
      notify(action==='album'?'已保存到相册':action==='share'?'已调用分享面板':'已打开笔记编辑页')
    })
  }
  return <>
    <Tool icon="newFile" label="新建空白" disabled={busy} onClick={()=>void run(()=>switchWork())}/>
    <Tool icon="folder" label="我的作品" disabled={busy} onClick={()=>void run(async()=>{
      await queue.current
      setGallery(await list())
    })}/>
    <Tool icon="save" label="保存作品" disabled={busy} onClick={()=>void run(async()=>{
      commit();await persist(live,true);notify('已保存到我的作品')
    })}/>
    {status && <small className="save-status">{status}</small>}
    <details ref={menu} className="export-menu">
      <summary className="tool primary">导出</summary>
      <div className="export-options">
        <button onClick={()=>void run(()=>showImage(false))}>布片 PNG · 透明背景</button>
        <button onClick={()=>void run(()=>showImage(true))}>桌面场景 PNG</button>
      </div>
    </details>
    <UpgradeEntry/>
    {(gallery||image) && createPortal(<div className="work-shade" onKeyDown={e=>e.stopPropagation()}>
      <section role="dialog" aria-modal="true" aria-label={gallery?'我的作品':'导出图片'} className="work-dialog">
        <button className="work-close" disabled={busy} onClick={()=>{setGallery(undefined);setImage(undefined);setPreview('')}}>关闭</button>
        {gallery?<><h3>我的作品</h3>
          <p>作品自动保存在当前小工具中，清理数据可能导致丢失。点击作品继续编辑。</p>
          <UpgradeEntry className="pro-gallery-entry"/>
          {!gallery.works.length && <p>还没有作品，开始创作后会自动保存。</p>}
          {!!gallery.damaged && <p>有 {gallery.damaged} 份索引暂时无法读取，原数据已保留。</p>}
          {gallery.works.map(w=><div key={w.id} className="work-row">
            <button disabled={busy} onClick={()=>void run(()=>switchWork(w.id))}>
              {new Date(w.updated).toLocaleString()} · {w.layers} 层{w.id===active.current?' · 当前':''}
            </button>
            <button disabled={busy} onClick={()=>void run(async()=>{
              if(!confirm('永久删除此作品？'))return
              await queue.current
              await removeWork(w.id)
              if(w.id===active.current){active.current=newId();saved.current=latest.current;setStatus('未保存')}
              setGallery(await list())
            })}>删除</button>
          </div>)}
        </>:<><h3>导出图片</h3>
          <img alt="作品预览" src={preview}/>
          {has('saveImageToPhotosAlbum')?<button disabled={busy} onClick={()=>send('album')}>保存到相册</button>:<p>当前环境仅可预览，无法保存到相册。</p>}
          {share && <button disabled={busy} onClick={()=>send('share')}>全屏分享</button>}
          {has('postNote') && <button disabled={busy} onClick={()=>send('note')}>写笔记</button>}
        </>}
      </section>
    </div>,document.body)}
  </>
}
