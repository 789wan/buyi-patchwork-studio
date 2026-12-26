import { useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { EditorCanvas } from '../src/canvas/EditorCanvas'
import { defaultArtboard, defaultLineBrush, type Project } from '../src/editor/model'
import { builtinTiles } from '../src/assets/catalog'
import '../src/app/styles.css'
const initial: Project={schemaVersion:7,artboard:{...defaultArtboard,width:1200,height:1600},motifs:[],textiles:[],layers:[],reference:{asset:{png:''},x:600,y:800,width:300,scale:1,angle:0,opacity:.4,locked:false,visible:true}}
let latest=initial, update: (p:Project)=>void, moves=0
function Fixture(){
 const [project,setProject]=useState(initial)
 useLayoutEffect(()=>{latest=project;update=setProject},[project])
 const ref=project.reference!
 return <EditorCanvas project={project} tiles={builtinTiles} selected={[]} mode="select" brush={defaultLineBrush} shape="freehand" rounding={0}
   onDraw={()=>{}} onSelect={()=>{}} onSelectAll={()=>{}} onTransform={()=>{}} onScale={()=>{}}
   moveReference={ref.visible&&!ref.locked?(x,y)=>{moves++;setProject(p=>({...p,reference:{...p.reference!,x,y}}))}:undefined}/>
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
async function run(){
 await frame();await frame()
 const checks:string[]=[]
 const overlay=document.querySelector<HTMLDivElement>('.drawing-overlay')!,bounds=overlay.getBoundingClientRect()
 // Synthetic pointer IDs have no native capture. Stub capture only for this event-mapping fixture.
 overlay.setPointerCapture=()=>{}
 const send=(type:string,x:number,y:number)=>overlay.dispatchEvent(new PointerEvent(type,{pointerId:42,pointerType:'touch',isPrimary:true,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y,bubbles:true}))
 send('pointerdown',bounds.x+bounds.width/2,bounds.y+bounds.height/2)
 send('pointermove',bounds.x+bounds.width*.6,bounds.y+bounds.height*.55)
 await frame()
 if(Math.abs(latest.reference!.x-720)>1e-5||Math.abs(latest.reference!.y-880)>1e-5)throw Error('触屏移动未正确映射到逻辑坐标')
 send('lostpointercapture',0,0);checks.push('touch 指针位移正确换算为逻辑坐标，丢失捕获结束手势')
 if(getComputedStyle(overlay).touchAction!=='none')throw Error('底稿拖动区未禁用原生触屏滚动')
 const before=moves;update({...latest,reference:{...latest.reference!,locked:true}});await frame();await frame()
 if(document.querySelector('.drawing-overlay'))throw Error('锁定后仍有拖动覆盖层')
 send('pointermove',bounds.x+bounds.width*.8,bounds.y+bounds.height*.8)
 await frame();if(moves!==before)throw Error('锁定后触屏仍可移动底稿')
 checks.push('锁定后移除拖动覆盖层，旧指针不能继续修改底稿')
 update({...latest,reference:{...latest.reference!,locked:false,visible:false}});await frame();await frame()
 if(document.querySelector('.drawing-overlay'))throw Error('隐藏后仍有拖动覆盖层')
 checks.push('隐藏底稿后移除拖动覆盖层')
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks,limitation:'合成 touch PointerEvent；原生指针捕获使用测试桩，尚未验证真实触屏设备。'},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.getElementById('result')!.textContent=String(e);document.body.dataset.result='failed'})
