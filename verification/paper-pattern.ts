import { makePaperPlan, paperOutline, PAPER_SIZES, PAPER_MARGIN, PAPER_TOP, LABEL_HEIGHT } from '../src/geometry/paperPattern'
import { paperPdf } from '../src/io/paperPdf'
import { defaultArtboard, makePatch, newId, type Project, type Motif } from '../src/editor/model'
import { physicalSize } from '../src/editor/physical'
import { textiles, builtinTiles } from '../src/assets/catalog'
import { normalizePath } from '../src/geometry/paths'
import { handDrawnPatch, handDrawnLine } from '../src/geometry/drawing'
import { defaultLineBrush } from '../src/editor/model'
import { readSvg } from '../src/io/svg'
import { readModel } from '../src/io/project'
import { createTemplate, parseTemplate, serializeTemplate, templatePreview } from '../src/io/template'
import { parseResource } from '../src/io/designer'
import { historyReducer, startHistory } from '../src/editor/history'
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
const near=(a:number,b:number)=>Math.abs(a-b)<.0001
const freeze=(value:unknown)=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze)}return value}
const rect=(w:number,h:number,name='测试布片')=>{const motif:Motif={id:newId(),name,path:'M '+(-w/2)+' '+(-h/2)+' L '+w/2+' '+(-h/2)+' L '+w/2+' '+h/2+' L '+(-w/2)+' '+h/2+' Z',fillRule:'evenodd'};return {motif,patch:makePatch(motif,'linen',360,480)}}
const base=():Project=>({schemaVersion:7,artboard:{...defaultArtboard,mmPerUnit:.5},motifs:[],textiles,layers:[],groups:[]})
async function run(){
 const checks:string[]=[],reports:unknown[]=[]
 assert(physicalSize(defaultArtboard).width===180&&physicalSize(defaultArtboard).height===240,'默认尺寸换算错误')
 let p=base();const r=rect(120,80,'矩形60x40mm');p.motifs.push(r.motif);p.layers.push(r.patch)
 const original=JSON.stringify(p),simple=makePaperPlan(p);assert(near(simple.pieces[0].width,60)&&near(simple.pieces[0].height,40),'矩形mm尺寸不准');assert(simple.pages.length===1,'简单布片和校准框应在一页')
 const moved={...r.patch,transform:{...r.patch.transform,x:-12000,y:15000}};assert(paperOutline(p,moved).path===simple.pieces[0].path,'作品位置或遮挡改变纸样轮廓')
 const rotated={...r.patch,transform:{...r.patch.transform,angle:90,scale:2,flipX:true}};const rotatedPiece=paperOutline(p,rotated);assert(near(rotatedPiece.width,80)&&near(rotatedPiece.height,120),'旋转缩放后的mm尺寸不准确')
 const triangle:Motif={id:newId(),name:'非对称三角形',path:normalizePath('M 0 0 L 100 0 L 20 70 Z',new DOMMatrix()).path,fillRule:'nonzero'};p.motifs.push(triangle);const tri=makePatch(triangle,'linen',50,40),plain=paperOutline(p,tri),mirrored=paperOutline(p,{...tri,transform:{...tri.transform,flipX:true}})
 for(let i=0;i<plain.commands.length;i++)if(plain.commands[i][0]==='M'||plain.commands[i][0]==='L'){assert(near(Number(plain.commands[i][1])+Number(mirrored.commands[i][1]),plain.width),'镜像没有保留')}
 checks.push('统一mm、完整遮挡轮廓、位置独立、旋转/缩放与非对称镜像')
 const hole:Motif={id:newId(),name:'带孔布片',path:normalizePath('M 0 0 L 120 0 L 120 100 L 0 100 Z M 40 30 L 80 30 L 80 70 L 40 70 Z',new DOMMatrix()).path,fillRule:'evenodd'};p.motifs.push(hole);p.layers.push(makePatch(hole,'linen',360,480))
 const hand=handDrawnPatch(Array.from({length:72},(_,i)=>({x:200+70*Math.cos(i/72*Math.PI*2),y:200+45*Math.sin(i/72*Math.PI*2)})),'linen',60)!;p.motifs.push(hand.motif);p.layers.push(hand.patch)
 const svg=readSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150"><g id="组合"><rect x="10" y="10" width="70" height="40" fill="#88aa66"/><path d="M 100 10 C 170 5 180 80 120 90 Z" fill="#aabbcc"/></g></svg>','测试.svg',p.artboard,'linen',true);p.motifs.push(...svg.motifs);p.layers.push(...svg.layers);p.groups=svg.groups
 const line=handDrawnLine([{x:0,y:0},{x:100,y:80}],defaultLineBrush)!;p.layers.push(line)
 const combined=makePaperPlan(p);assert(combined.pieces.length===5&&combined.skipped===1,'布片或组合没有按图层拆分');assert(combined.pieces[1].commands.filter(c=>c[0]==='Z').length===2,'孔洞丢失');assert(combined.pieces.some(p=>p.commands.some(c=>c[0]==='C'||c[0]==='Q')),'曲线被栅格化或折线化')
 checks.push('手绘、SVG组合逐片提取、孔洞、贝塞尔曲线和开放缝线排除')
 const outputs=document.getElementById('outputs')!,link=async(name:string,blob:Blob)=>{const a=document.createElement('a');a.textContent=name;a.href=URL.createObjectURL(blob);a.download=name;outputs.append(a,document.createElement('br'))}
 for(const id of ['a4','a3','letter'] as const){
  const plan=makePaperPlan(p,id);assert(!plan.oversized.length,'测试小布片不应超大');assert(plan.pages.length===1,'小布片应优先排在一页');let count=0,cal=0
  for(const page of plan.pages){
   const boxes=page.pieces.map(({piece,x,y})=>({x,y,width:Math.max(9,piece.width),height:piece.height+LABEL_HEIGHT}));if(page.calibration){cal++;boxes.push({...page.calibration,width:56,height:64})}
   for(const b of boxes)assert(b.x>=PAPER_MARGIN-.001&&b.y>=PAPER_TOP-.001&&b.x+b.width<=plan.paper.width-PAPER_MARGIN+.001&&b.y+b.height<=plan.paper.height-PAPER_MARGIN+.001,'布片超出纸张边界')
   boxes.forEach((a,i)=>boxes.slice(i+1).forEach(b=>assert(a.x+a.width+5.99<=b.x||b.x+b.width+5.99<=a.x||a.y+a.height+5.99<=b.y||b.y+b.height+5.99<=a.y,'纸样间距不足或重叠')));count+=page.pieces.length
  }
  assert(count===plan.pieces.length&&cal===1,'纸样丢失或校准框重复')
  const pdf=paperPdf(plan),source=await pdf.text();assert(source.includes('%PDF-1.4')&&source.includes('50 50 re S')&&source.includes('/PrintScaling /None')&&!source.includes('/Subtype /Image'),'不是带校准的矢量PDF');await link(id+'.pdf',pdf);reports.push({paper:plan.paper,pages:plan.pages.length,pieces:plan.pieces.map(p=>({number:p.number,name:p.name,width:p.width,height:p.height})),calibration:plan.pages.findIndex(p=>p.calibration)+1})
 }
 checks.push('三种纸张、单页优先、矢量黑色轮廓、编号、6mm间距及50mm校准框')
 const multi=base(),large=rect(200,200,'100mm方片');multi.motifs.push(large.motif);for(let i=0;i<8;i++)multi.layers.push({...large.patch,id:newId()});const many=makePaperPlan(multi);assert(many.pages.length>1&&many.pages.flatMap(p=>p.pieces).length===8&&many.pieces.every(p=>near(p.width,100)),'多页布片被缩小或丢失');await link('multipage.pdf',paperPdf(many))
 const oversized=base(),giant=rect(400,220,'200mm宽布片');oversized.motifs.push(giant.motif);oversized.layers.push(giant.patch);const a4=makePaperPlan(oversized,'a4'),a3=makePaperPlan(oversized,'a3');assert(a4.oversized.length===1&&!a3.oversized.length,'大布片纸张范围判断错误');let rejected=false;try{paperPdf(a4)}catch{rejected=true}assert(rejected,'不应静默缩小或遗漏超大布片');await link('large-a3.pdf',paperPdf(a3))
 checks.push('不缩小的自动分页、超大布片阻止导出与换A3恢复')
 const saved=readModel(JSON.parse(JSON.stringify(p)));assert(saved.artboard.mmPerUnit===.5,'作品没有保存mm比例');const tpl=parseTemplate(serializeTemplate(createTemplate(p,p.layers.map(l=>l.id),'纸样验证','decorations')));assert(tpl.project.artboard.mmPerUnit===.5,'模板丢失实际尺寸设置');tpl.preview=templatePreview(tpl,builtinTiles);const pack=parseResource(JSON.stringify({format:'buyi-resource',version:1,id:'paper-pattern-check',type:'pattern',name:'纸样验证',categoryId:'decorations',tags:[],thumbnail:tpl.preview,template:tpl}));assert(pack.template.project.artboard.mmPerUnit===.5,'资源包丢失尺寸设置')
 let history=startHistory(p);history=historyReducer(history,{type:'edit',update:q=>({...q,artboard:{...q.artboard,mmPerUnit:1}})});history=historyReducer(history,{type:'undo'});assert(history.present.artboard.mmPerUnit===.5,'实际尺寸撤销失败');history=historyReducer(history,{type:'redo'});assert(history.present.artboard.mmPerUnit===1,'实际尺寸重做失败')
 const old=readModel(JSON.parse(original));delete old.artboard.mmPerUnit;assert(makePaperPlan(old).pieces[0].width===30,'旧作品默认换算失败');const before=JSON.stringify(p);freeze(p);const stable=await paperPdf(makePaperPlan(p)).text();assert(stable===await paperPdf(makePaperPlan(p)).text(),'重复导出不稳定');assert(before===JSON.stringify(p),'纸样导出修改了原作品')
 await link('sample.patchwork.json',new Blob([JSON.stringify(p)],{type:'application/json'}));await link('sample-plan.json',new Blob([JSON.stringify(combined)],{type:'application/json'}));
 const descriptor=Object.getOwnPropertyDescriptor(window,'devicePixelRatio'),zoom=document.documentElement.style.zoom
 const environments=[]
 try{for(const [dpr,scale]of [[1,.8],[1.25,1],[2,1.25],[3,1.5]]){Object.defineProperty(window,'devicePixelRatio',{value:dpr,configurable:true});document.documentElement.style.zoom=String(scale);const fresh=readModel(JSON.parse(JSON.stringify(p)));assert(await paperPdf(makePaperPlan(fresh)).text()===stable,'DPR或显示缩放改变PDF尺寸');environments.push({dpr,cssZoom:scale,identicalPdf:true})}}
 finally{if(descriptor)Object.defineProperty(window,'devicePixelRatio',descriptor);else Reflect.deleteProperty(window,'devicePixelRatio');document.documentElement.style.zoom=zoom}
 checks.push('保存重开、模板/资源包、旧作品、撤销重做、冻结源数据及重复导出不变')
 checks.push('4组DPR读取值/CSS缩放模拟的PDF字节一致（非真实设备测试）')
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks,reports,environments,multiPages:many.pages.length,paperSizes:PAPER_SIZES},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.getElementById('result')!.textContent=String(e);document.body.dataset.result='failed';throw e})
