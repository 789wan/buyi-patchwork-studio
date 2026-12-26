import { useMemo, useState } from 'react'
import type { Project } from '../editor/model'
import { mmText, physicalSize } from '../editor/physical'
import { makePaperPlan, PAPER_SIZES, PAPER_MARGIN, PAPER_TOP, LABEL_HEIGHT, type PaperId } from '../geometry/paperPattern'
import { savePaperPdf } from '../io/paperPdf'

export function PaperPanel({project,onError,onSize}:{project:Project;onError:(error:unknown)=>void;onSize:()=>void}){
 const [paperId,setPaperId]=useState<PaperId>('a4'),[pageIndex,setPageIndex]=useState(0)
 const result=useMemo(()=>{try{return{plan:makePaperPlan(project,paperId)}}catch(error){return{error: error instanceof Error?error.message:'无法读取布片轮廓。'}}},[project,paperId])
 const {plan}=result,size=physicalSize(project.artboard),index=Math.min(pageIndex,Math.max(0,(plan?.pages.length??0)-1)),page=plan?.pages[index]
 return <div className="paper-panel">
  <label className="paper-select">纸张规格<select aria-label="纸张规格" value={paperId} onChange={event=>{setPaperId(event.currentTarget.value as PaperId);setPageIndex(0)}}>{PAPER_SIZES.map(p=><option key={p.id} value={p.id}>{p.name} · {p.width} × {p.height} mm</option>)}</select></label>
  <p className="quiet">作品实际尺寸：{mmText(size.width)} × {mmText(size.height)} mm <button type="button" className="size-link" onClick={onSize}>调整尺寸</button></p>
  <p className="paper-print-hint">打印时选「100% / 实际大小」，关闭「适合页面」。先测量 50 × 50 mm 校准框。</p>
  {result.error&&<p role="alert" className="size-error">{result.error}</p>}
  {plan&&<>
   <p className="quiet">{plan.pieces.length} 片布片 · {plan.pages.length} 页 · 编号对应下方清单</p>
   {plan.skipped>0&&<p className="quiet">{plan.skipped} 个开放缝线或绣字图层不属于可裁剪布片，未导出。</p>}
   {plan.oversized.length>0&&<div className="size-error" role="alert"><p>以下布片超过单页可打印范围，请换用更大纸张，或在作品中调整实际尺寸。不会缩小或遗漏布片导出。</p><p>当前单片上限：{mmText(plan.paper.width-2*PAPER_MARGIN)} × {mmText(plan.paper.height-PAPER_TOP-PAPER_MARGIN-LABEL_HEIGHT)} mm（已留页边距及编号位置）。</p><ul>{plan.oversized.map(p=><li key={p.id}>{p.number} {p.name}：{mmText(p.width)} × {mmText(p.height)} mm</li>)}</ul></div>}
   {!plan.pieces.length&&<p className="quiet">请先绘制或添加闭合布片。缝线和文字没有可裁剪的封闭区域。</p>}
   <button type="button" className="tool paper-download" disabled={!plan.pieces.length||!!plan.oversized.length} onClick={()=>{try{savePaperPdf(plan)}catch(error){onError(error)}}}>导出 1:1 纸样 PDF</button>
   {page&&<>
    {plan.pages.length>1?<label className="paper-select">预览页<select aria-label="纸样预览页" value={index} onChange={event=>setPageIndex(Number(event.currentTarget.value))}>{plan.pages.map((_,i)=><option key={i} value={i}>第 {i+1} 页 / 共 {plan.pages.length} 页</option>)}</select></label>:<p className="quiet">纸样预览</p>}
    <svg className="paper-preview" role="img" aria-label={'纸样预览第'+(index+1)+'页'} viewBox={'0 0 '+plan.paper.width+' '+plan.paper.height}>
     <rect width={plan.paper.width} height={plan.paper.height} fill="white"/>
     <g fill="black" fontFamily="Arial, sans-serif"><text x="10" y="13" fontSize="3.8">BUYI - CUTTING PATTERNS</text><text x="10" y="19" fontSize="2.8">{plan.paper.name} / Page {index+1} of {plan.pages.length}</text></g>
     {page.pieces.map(({piece,x,y})=><g key={piece.id} transform={'translate('+x+' '+y+')'}><path d={piece.path} fill="none" stroke="black" strokeWidth=".2" strokeLinejoin="round" strokeLinecap="round"/><text y={piece.height+4} fontFamily="Arial, sans-serif" fontSize="2.8">{piece.number}</text></g>)}
     {page.calibration&&<g transform={'translate('+page.calibration.x+' '+page.calibration.y+')'}><text x="3" y="4" fontFamily="Arial, sans-serif" fontSize="2.8">50 x 50 mm</text><rect x="3" y="8" width="50" height="50" fill="none" stroke="black" strokeWidth=".2"/><text x="3" y="63" fontFamily="Arial, sans-serif" fontSize="2.5">Measure this square</text></g>}
     <text x="10" y={plan.paper.height-5} fontFamily="Arial, sans-serif" fontSize="2.7">PRINT AT 100% / ACTUAL SIZE - DO NOT FIT TO PAGE</text>
    </svg>
    <p className="quiet">预览为缩略显示，PDF 保持实际尺寸。{plan.pages.some(p=>p.calibration)&&'校准框在第 '+(plan.pages.findIndex(p=>p.calibration)+1)+' 页。'}</p>
   </>}
   <ol className="paper-piece-list">{plan.pieces.map(p=><li key={p.id}><span>{p.number} · {p.name}</span><small>{mmText(p.width)} × {mmText(p.height)} mm</small></li>)}</ol>
  </>}
 </div>
}
