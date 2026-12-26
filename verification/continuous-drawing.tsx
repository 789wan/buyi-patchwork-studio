import {createRoot} from 'react-dom/client'
import {App} from '../src/app/App'
import '../src/app/styles.css'
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
const tick=()=>new Promise(r=>setTimeout(r,35))
const click=async(name:string)=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name);assert(b,'找不到按钮 '+name);b!.click();await tick()}
const pressed=(name:string)=>document.querySelector('button[aria-label="'+name+'"]')?.getAttribute('aria-pressed')==='true'
function draw(shape:'freehand'|'rectangle',offset:number){
 const svg=document.querySelector('svg[aria-label="手绘布片区域"]') as SVGSVGElement;assert(svg,'布片绘制区域丢失');svg.setPointerCapture=()=>{};svg.hasPointerCapture=()=>false
 const box=svg.getBoundingClientRect(),emit=(type:string,x:number,y:number)=>svg.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerId:1,button:0,buttons:type==='pointerup'?0:1,clientX:box.x+x*box.width,clientY:box.y+y*box.height}))
 if(shape==='freehand'){emit('pointerdown',offset+.12,.30);for(let i=1;i<=48;i++){const a=i/48*Math.PI*2;emit('pointermove',offset+.12*Math.cos(a),.30+.12*Math.sin(a))}emit('pointerup',offset+.12,.30)}
 else{emit('pointerdown',.2,.6);emit('pointermove',.6,.8);emit('pointerup',.6,.8)}
}
async function run(){
 createRoot(document.getElementById('root')!).render(<App/>);await tick();await click('手绘布片');await click('回针')
 const gap=()=>document.querySelector('input[type="range"][value="3"]')
 assert(gap(),'回针默认间距没有3px');draw('freehand',.28);await tick();assert(pressed('手绘布片'),'第一片完成后退出绘制');draw('freehand',.65);await tick();assert(pressed('手绘布片'),'第二片完成后退出绘制')
 assert(document.querySelector('.canvas-footer')?.textContent?.includes('2 片布片'),'没有生成两片独立布片')
 await click('撤销');assert(pressed('手绘布片'),'撤销切换了工具');assert(document.querySelector('.canvas-footer')?.textContent?.includes('1 片布片'),'撤销未减少一个对象');await click('重做')
 await click('矩形');draw('rectangle',0);await tick();assert(pressed('手绘布片'),'几何布片退出绘制');assert(document.querySelector('.canvas-footer')?.textContent?.includes('3 片布片'),'几何布片未生成')
 await click('移动');assert(pressed('移动')&&!document.querySelector('svg[aria-label="手绘布片区域"]'),'移动工具没有退出绘制')
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks:['连续两次自由布片','回针3px及画笔参数保留','一笔一历史记录与撤销重做','几何布片保留工具','主动点击移动后退出绘制']},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.getElementById('result')!.textContent=String(e);document.body.dataset.result='failed';throw e})
