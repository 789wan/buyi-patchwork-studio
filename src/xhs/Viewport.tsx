import {useRef,useState,type ReactNode,type TouchEvent} from 'react'

const clamp=(v:number,limit:number)=>Math.max(-limit,Math.min(limit,v))
const fit={x:0,y:0,k:1}
export function Viewport({children}:{children:ReactNode}){
  const [view,setView]=useState(fit)
  const [generation,resetCanvas]=useState(0)
  const start=useRef<{x:number;y:number;distance:number;view:typeof fit}|null>(null)
  function touch(e:TouchEvent<HTMLDivElement>){
    if(e.touches.length<2){
      if(start.current)e.stopPropagation()
      if(!e.touches.length && start.current) finish()
      return
    }
    e.stopPropagation()
    const [a,b]=[e.touches[0],e.touches[1]]
    const box=e.currentTarget.getBoundingClientRect()
    const x=(a.clientX+b.clientX-box.left-box.right)/2
    const y=(a.clientY+b.clientY-box.top-box.bottom)/2
    const distance=Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
    const s=start.current
    if(!s){
      start.current={x,y,distance,view}
      return
    }
    const k=Math.max(1,Math.min(4,s.view.k*distance/s.distance))
    setView({k,x:clamp(x-(s.x-s.view.x)*k/s.view.k,box.width*(k-1)/2),
      y:clamp(y-(s.y-s.view.y)*k/s.view.k,box.height*(k-1)/2)})
  }
  function finish(){
    // Keep the touch target mounted until both fingers lift, then discard any draft stroke.
    start.current=null
    resetCanvas(n=>n+1)
  }
  function suppress(e:{stopPropagation:()=>void}){if(start.current)e.stopPropagation()}
  return <div className="x-viewport" onPointerUpCapture={suppress} onPointerMoveCapture={suppress} onTouchStartCapture={touch} onTouchMoveCapture={touch}
    onTouchEndCapture={touch} onTouchCancelCapture={()=>{if(start.current)finish()}}>
    <div key={generation} style={{width:'100%',height:'100%',transform:view.k===1?'none':`translate(${view.x}px,${view.y}px) scale(${view.k})`}}>{children}</div>
    <div className="x-zoom">
      <button aria-label="缩小画板" onClick={()=>setView({...fit,k:Math.max(1,view.k/1.3)})}>−</button>
      <button aria-label="适配画板" onClick={()=>setView(fit)}>{Math.round(view.k*100)}%</button>
      <button aria-label="放大画板" onClick={()=>setView({...fit,k:Math.min(4,view.k*1.3)})}>＋</button>
    </div>
  </div>
}
