import type { PaperPlan, PaperPiece } from '../geometry/paperPattern'
import { saveBlob } from './project'

const PT_PER_MM=72/25.4
const n=(v:number)=>{if(!Number.isFinite(v))throw Error('纸样包含无效坐标。');return Number(v.toFixed(6)).toString()}
const literal=(s:string)=>s.replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&')
function pathOperators(piece:PaperPiece){
 let x=0,y=0,sx=0,sy=0
 return piece.commands.map(command=>{
  switch(command[0]){
   case 'M':x=sx=command[1];y=sy=command[2];return n(x)+' '+n(y)+' m'
   case 'L':x=command[1];y=command[2];return n(x)+' '+n(y)+' l'
   case 'C':x=command[5];y=command[6];return command.slice(1).map(v=>n(Number(v))).join(' ')+' c'
   case 'Q':{const cx=command[1],cy=command[2],ex=command[3],ey=command[4],result=[x+(cx-x)*2/3,y+(cy-y)*2/3,ex+(cx-ex)*2/3,ey+(cy-ey)*2/3,ex,ey].map(n).join(' ')+' c';x=ex;y=ey;return result}
   case 'Z':x=sx;y=sy;return 'h'
   default:throw Error('纸样包含未转换的路径命令。')
  }
 }).join('\n')
}
const text=(value:string,x:number,y:number,size=3)=>'BT /F1 '+n(size)+' Tf 1 0 0 -1 '+n(x)+' '+n(y)+' Tm ('+literal(value)+') Tj ET'

/** Task-scoped PDF 1.4 writer: vector paths and standard Helvetica only, without rasterizing the design. */
export function paperPdf(plan:PaperPlan):Blob{
 if(plan.oversized.length)throw Error('有布片超过单页可打印范围，请选择更大的纸张或调整实际尺寸。')
 if(!plan.pieces.length||!plan.pages.length)throw Error('作品中没有可裁剪的闭合布片。')
 const objects:string[]=['','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'],pageIds:number[]=[]
 const add=(value:string)=>{objects.push(value);return objects.length}
 plan.pages.forEach((page,index)=>{
  const content=['q',n(PT_PER_MM)+' 0 0 '+n(-PT_PER_MM)+' 0 '+n(plan.paper.height*PT_PER_MM)+' cm','0 G 0 g 0.2 w 1 J 1 j',text('BUYI - CUTTING PATTERNS',10,13,3.8),text(plan.paper.name+' / Page '+(index+1)+' of '+plan.pages.length,10,19,2.8)]
  for(const item of page.pieces){content.push('q 1 0 0 1 '+n(item.x)+' '+n(item.y)+' cm',pathOperators(item.piece),'S Q',text(item.piece.number,item.x,item.y+item.piece.height+4,2.8))}
  if(page.calibration){const {x,y}=page.calibration;content.push(text('50 x 50 mm',x+3,y+4,2.8),n(x+3)+' '+n(y+8)+' 50 50 re S',text('Measure this square',x+3,y+63,2.5))}
  content.push(text('PRINT AT 100% / ACTUAL SIZE - DO NOT FIT TO PAGE',10,plan.paper.height-5,2.7),'Q')
  const stream=content.join('\n')+'\n',contentId=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
  pageIds.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+n(plan.paper.width*PT_PER_MM)+' '+n(plan.paper.height*PT_PER_MM)+'] /Resources << /Font << /F1 3 0 R >> >> /Contents '+contentId+' 0 R >>'))
 })
 objects[0]='<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'
 objects[1]='<< /Type /Pages /Count '+pageIds.length+' /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] >>'
 let pdf='%PDF-1.4\n',offsets=[0]
 for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
 return new Blob([pdf],{type:'application/pdf'})
}
export function savePaperPdf(plan:PaperPlan){saveBlob(paperPdf(plan),'布间纸样-'+plan.paper.name+'.pdf')}
