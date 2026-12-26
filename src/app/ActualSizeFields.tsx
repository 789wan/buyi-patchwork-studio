import { useEffect, useState } from 'react'
import { mmText } from '../editor/physical'

export function ActualSizeFields({width,height,label,onApply}:{width:number;height:number;label:string;onApply:(width:number)=>void|false}){
 const [draft,setDraft]=useState({width:mmText(width),height:mmText(height)}),[error,setError]=useState(''),[dirty,setDirty]=useState(false),[axis,setAxis]=useState<'width'|'height'>('width')
 useEffect(()=>{setDraft({width:mmText(width),height:mmText(height)});setError('');setDirty(false)},[width,height])
 const change=(axis:'width'|'height',value:string)=>{setError('');setDirty(true);setAxis(axis);setDraft(current=>{const next={...current,[axis]:value},number=Number(value);if(value&&Number.isFinite(number)&&number>0)next[axis==='width'?'height':'width']=mmText(axis==='width'?number*height/width:number*width/height);return next})}
 const commit=()=>{if(!dirty)return;const value=axis==='width'?Number(draft.width):Number(draft.height)*width/height,h=value*height/width;if(!draft.width||!draft.height||!Number.isFinite(value+h)||Math.min(value,h)<.01||Math.max(value,h)>10000){setError('请输入 0.01—10000 mm 范围内的尺寸。');return}if(Math.abs(value-width)>.000001&&onApply(value)===false)setDraft({width:mmText(width),height:mmText(height)});setDirty(false)}
 return <div className="actual-size-fields">
  <div className="mm-inputs">{(['width','height'] as const).map(axis=><label key={axis}>{axis==='width'?'宽度':'高度'} <span>mm</span>
   <input type="number" inputMode="decimal" aria-label={label+(axis==='width'?'宽度':'高度')+'（mm）'} min="0.01" max="10000" step="0.1" value={draft[axis]} onChange={event=>change(axis,event.currentTarget.value)} onBlur={commit} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur()}}}/>
  </label>)}</div>
  {error&&<p className="size-error" role="alert">{error}</p>}
  <p className="quiet">宽高等比联动，不拉伸图形。</p>
 </div>
}
