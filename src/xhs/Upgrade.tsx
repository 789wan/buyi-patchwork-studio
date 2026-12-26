import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Icon} from '../app/Icon'
import {call,has} from './bridge'
import {upgradeCatalog} from './upgradeCatalog'

type UpgradeActions={open:(feature?:string)=>void;beforeNavigate:(save:()=>Promise<void>)=>()=>void}
const UpgradeContext=createContext<UpgradeActions>({open:()=>{},beforeNavigate:()=>()=>{}})
export const useUpgrade=()=>useContext(UpgradeContext)
export function UpgradeEntry({className=''}:{className?:string}){
  const {open}=useUpgrade()
  return import.meta.env.BUYI_FREE===true?<button type="button" className={'pro-entry '+className} onClick={()=>open()}>
    <span className="pro-mark">PRO</span><span>高级版</span>
  </button>:null
}
export function UpgradeProvider({children}:{children:ReactNode}){
  const [feature,setFeature]=useState<string>()
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const save=useRef<()=>Promise<void>>(async()=>{})
  const dialog=useRef<HTMLElement>(null)
  const inFlight=useRef(false)
  const open=useCallback((name='')=>{if(!inFlight.current){setMessage('');setFeature(name)}},[])
  const beforeNavigate=useCallback((action:()=>Promise<void>)=>{
    save.current=action
    return ()=>{if(save.current===action)save.current=async()=>{}}
  },[])
  const actions=useMemo(()=>({open,beforeNavigate}),[open,beforeNavigate])
  const shown=feature!==undefined
  useEffect(()=>{
    if(!shown)return
    const previous=document.activeElement
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return ()=>{if(previous instanceof HTMLElement && previous.isConnected)previous.focus()}
  },[shown])
  const target=import.meta.env.BUYI_TARGET as string|undefined
  const supported=has('navigateToMiniTool')
  async function navigate(){
    if(inFlight.current||!target||!supported)return
    inFlight.current=true;setBusy(true);setMessage('')
    try{
      try{await save.current()}catch{throw Error('当前作品未能保存，请关闭此窗口并先保存作品，再重试。')}
      await call('navigateToMiniTool',{appId:target,extraData:{entry:'upgrade',feature:feature||'overview'}})
      setMessage('已请求打开高级版。购买与访问结果请以小红书页面为准。')
    }catch(e){setMessage(e instanceof Error?e.message:'暂时无法打开高级版，请稍后重试。')}
    finally{inFlight.current=false;setBusy(false)}
  }
  const totals=upgradeCatalog.totals
  return <UpgradeContext.Provider value={actions}>{children}
    {shown && createPortal(<div className="upgrade-shade" onClick={e=>{if(e.target===e.currentTarget&&!busy)setFeature(undefined)}}>
      <section className="upgrade-dialog" role="dialog" aria-modal="true" aria-labelledby="upgrade-title" aria-describedby="upgrade-description" ref={dialog}
        onKeyDown={e=>{
          e.stopPropagation()
          if(e.key==='Escape'&&!busy){e.preventDefault();setFeature(undefined)}
          if(e.key==='Tab'){
            const buttons=dialog.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
            if(!buttons?.length){e.preventDefault();return}
            const first=buttons[0],last=buttons[buttons.length-1]
            if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
            else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
          }
        }}>
        <button type="button" className="upgrade-close" aria-label="关闭高级版介绍" disabled={busy} onClick={()=>setFeature(undefined)}><Icon name="close"/></button>
        <span className="upgrade-eyebrow">布间 <span className="pro-mark">PRO</span></span>
        <h2 id="upgrade-title">让灵感，多一种做法。</h2>
        <p id="upgrade-description">{feature?'「'+feature+'」是高级版内容。':'从精选案例到自由临摹，把更多想法做成作品。'}</p>
        <div className="upgrade-benefits">
          <div><Icon name="needle"/><span><strong>{totals.stitches} 种完整针法</strong><small>用链式绣、缎面绣、毛毯锁边丰富细节</small></span></div>
          <div><Icon name="upload"/><span><strong>图片底稿与自定义布料</strong><small>导入参考图临摹，使用自己的布纹搭配</small></span></div>
          <div><Icon name="shapes"/><span><strong>{totals.elements} 款素材 · {totals.patterns} 个案例</strong><small>包含免费精选与高级专属内容，可自由编辑</small></span></div>
          <div><Icon name="cloth"/><span><strong>{totals.textiles} 款内置布料</strong><small>更多配色与纹理，组合自己的手作风格</small></span></div>
        </div>
        <p className="upgrade-purchase">一次买断高级版，价格与购买结果以小红书页面为准。</p>
        {!target?<p className="upgrade-availability">高级版正在准备中，开放后可从这里查看。现在可以继续免费创作。</p>
          :!supported?<p className="upgrade-availability">请在支持高级版跳转的小红书版本中打开。</p>:null}
        <p className="upgrade-storage">两版作品分别保存，进入高级版不会自动带入当前作品。</p>
        {message && <p className="upgrade-message" role="status">{message}</p>}
        <div className="upgrade-actions">
          <button type="button" className="upgrade-continue" disabled={busy} onClick={()=>setFeature(undefined)}>继续免费创作</button>
          <button type="button" className="upgrade-primary" disabled={busy||!target||!supported} onClick={()=>void navigate()}>
            {busy?'正在保存并打开…':!target?'高级版即将开放':!supported?'请在小红书中打开':'查看高级版'}
          </button>
        </div>
      </section>
    </div>,document.body)}
  </UpgradeContext.Provider>
}
