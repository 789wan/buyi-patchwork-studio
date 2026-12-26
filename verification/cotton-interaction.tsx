import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {DrawingOverlay} from '../src/canvas/DrawingOverlay'
import {defaultArtboard,defaultLineBrush} from '../src/editor/model'
import {geometricOutline,type ShapeOutline} from '../src/geometry/shapes'
import type {DrawPoint} from '../src/geometry/drawing'
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
const tick=()=>new Promise(r=>setTimeout(r,40))
async function run(){
 const host=document.getElementById('fixture')!,view=createRoot(host),raw:DrawPoint[][]=[],outlines:ShapeOutline[]=[]
 flushSync(()=>view.render(<DrawingOverlay artboard={defaultArtboard} shape="freehand" rounding={20} thread={defaultLineBrush} onDraw={p=>raw.push(p)}/>))
 const prepare=()=>{const svg=host.querySelector('.drawing-overlay') as SVGSVGElement;svg.setPointerCapture=()=>{};svg.hasPointerCapture=()=>false;return svg}
 let svg=prepare();await tick();const original=svg.getBoundingClientRect.bind(svg);let reads=0;svg.getBoundingClientRect=()=>{reads++;return original()}
 const pointer=(type:string,x:number,y:number)=>svg.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,isPrimary:true,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y}))
 let box=original();pointer('pointerdown',box.x+box.width*.1,box.y+box.height*.5)
 for(let i=1;i<=100;i++)pointer('pointermove',box.x+box.width*(.1+.7*i/100),box.y+box.height*(.5+Math.sin(i*.1)*.1))
 await tick();pointer('pointerup',box.x+box.width*.8,box.y+box.height*.5)
 assert(raw.length===1&&Math.abs(raw[0].at(-1)!.x-576)<.2,'自由绘制终点错误');assert(reads<8,'每个指针事件重复读取布局 '+reads)
 flushSync(()=>view.render(<DrawingOverlay key="line" artboard={defaultArtboard} shape="line" rounding={20} thread={defaultLineBrush} onDraw={(_,g)=>g&&outlines.push(g)}/>))
 svg=prepare();await tick();box=svg.getBoundingClientRect();pointer('pointerdown',box.x+box.width*.1,box.y+box.height*.2)
 host.style.width='180px';host.style.height='240px';await tick();const smaller=svg.getBoundingClientRect();assert(smaller.width<box.width,'测试宿主没有实际缩小')
 pointer('pointerup',smaller.x+smaller.width*.7,smaller.y+smaller.height*.6)
 assert(outlines[0].path===geometricOutline('line',{x:72,y:192},{x:504,y:576})!.path,'绘制中缩放后坐标失效 '+outlines[0].path)
 box=svg.getBoundingClientRect();pointer('pointerdown',box.x+box.width*.2,box.y+box.height*.2);host.style.transform='translate(60px,30px)';window.dispatchEvent(new Event('scroll'));await tick();box=svg.getBoundingClientRect();pointer('pointerup',box.x+box.width*.8,box.y+box.height*.7)
 assert(outlines[1].path===geometricOutline('line',{x:144,y:192},{x:576,y:672})!.path,'滚动导致位置变化后缓存没有失效')
 pointer('pointerdown',box.x+15,box.y+15);window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));pointer('pointerup',box.x+150,box.y+160);assert(outlines.length===2,'Esc取消仍生成对象')
 flushSync(()=>view.unmount());document.body.dataset.result='passed';document.getElementById('result')!.textContent=JSON.stringify({passed:true,pointerMoves:100,layoutReads:reads,checks:['自由绘制与针线光标布局复用','绘制中实际改变宿主尺寸，坐标恢复','位置变化与滚动失效','Esc取消']},null,2)
}
run().catch(e=>{document.body.dataset.result='failed';document.getElementById('result')!.textContent=String(e);throw e})
