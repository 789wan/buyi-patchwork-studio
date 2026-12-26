import type { LetteringOptions } from '../geometry/lettering'
import { Slider, ThreadControls, units } from './Controls'

export function LetteringPanel({value,onChange,onAdd,busy}:{value:LetteringOptions;onChange:(value:LetteringOptions)=>void;onAdd:()=>void;busy:boolean}){
 return <form className="lettering-panel" onSubmit={event=>{event.preventDefault();if(!busy)onAdd()}}>
  <label>刺绣文字<textarea aria-label="刺绣文字" placeholder="例如：守拙 / Hello 2026" maxLength={96} rows={2} value={value.text}
   style={{fontFamily:'KaiTi, STKaiti, cursive'}} onChange={event=>onChange({...value,text:event.currentTarget.value})}/></label>
  <p className="quiet">中文、英文和数字，每次最多24字、3行。沿笔画中心走单线，保留自然手写起伏。</p>
  <Slider label="字号" value={value.size} min={24} max={180} step={2} format={units} onChange={size=>onChange({...value,size})} onCommit={()=>{}}/>
  <p className="quiet">固定平针 · 间距 0 px</p>
  <ThreadControls thread={{color:value.color,width:1.8,length:5,gap:0}} palette fixedStitch
   onChange={change=>{if(change.color)onChange({...value,color:change.color})}} onCommit={()=>{}}/>
  <button type="submit" className="tool" disabled={busy||!value.text.trim()}>{busy?'正在生成…':'生成绣字'}</button>
  <p className="quiet">生成后可移动、缩放和修改线色。文字会自动编组，针法及针脚参数保持固定。</p>
 </form>
}
