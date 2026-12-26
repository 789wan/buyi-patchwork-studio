import { defaultArtboard, defaultLineBrush, makePatch, isPatch, type Project, type Motif } from '../src/editor/model'
import { logicalSize, physicalSize, resizeArtwork, unitMM } from '../src/editor/physical'
import { CLOTH_SHAPES, clothOutline, clothFrame } from '../src/geometry/cloth'
import { builtinTiles, textiles } from '../src/assets/catalog'
import { readModel, readProject } from '../src/io/project'
import { historyReducer, startHistory } from '../src/editor/history'
import { makePaperPlan, paperOutline } from '../src/geometry/paperPattern'
import { paperPdf } from '../src/io/paperPdf'
import { drawArtboard, layerRenderer } from '../src/render/draw'
import { loadReference, drawReference, referenceBounds } from '../src/io/reference'
import { handDrawnLine, handDrawnPatch } from '../src/geometry/drawing'
import { readSvg } from '../src/io/svg'
import { makeLetters } from '../src/assets/letters'
import { artboardNeedles } from '../src/geometry/stitches'
const assert = (value: unknown, label: string) => { if (!value) throw new Error(label) }
const near = (a: number, b: number) => Math.abs(a-b) < Math.max(1,Math.abs(a),Math.abs(b))*1e-10
const checks: string[] = [], sizes: unknown[] = []
const link = (name: string, blob: Blob) => { const a=document.createElement('a'); a.download=name; a.href=URL.createObjectURL(blob); a.textContent=name; document.getElementById('outputs')!.append(a) }
const png = () => { const c=document.createElement('canvas'); c.width=120;c.height=80;const x=c.getContext('2d')!;x.fillStyle='#ab8ab9';x.fillRect(0,0,120,80);x.fillStyle='#ffedcc';x.fillRect(0,0,60,40);return c.toDataURL() }
async function run() {
 const motif: Motif={id:'size-rectangle',name:'40 × 30 mm 方片',path:'M -80 -60 H 80 V 60 H -80 Z',fillRule:'evenodd'}
 const patch=makePatch(motif,'linen',360,480)
 const hand=handDrawnPatch([{x:120,y:120},{x:230,y:120},{x:250,y:210},{x:150,y:230},{x:120,y:120}],'linen',60)!
 const line=handDrawnLine([{x:200,y:600},{x:280,y:550},{x:450,y:630}],defaultLineBrush)!
 const svg=readSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M 10 10 H 90 V 90 H 10 Z M 30 30 H 70 V 70 H 30 Z" fill-rule="evenodd" fill="#8aab77"/><path d="M 0 50 C 10 20 80 100 100 20" stroke="#302030" fill="none"/></svg>','测试.svg',defaultArtboard,'linen',true)
 const p: Project={schemaVersion:7,artboard:{...defaultArtboard,textileId:'linen',fill:undefined,textureScale:1},motifs:[motif,hand.motif,...svg.motifs],textiles,layers:[patch,hand.patch,line,...svg.layers,...makeLetters('A',defaultArtboard,defaultLineBrush)],groups:svg.groups,reference:{asset:{png:png()},x:360,y:480,width:500,scale:.65,angle:17,opacity:.4,locked:true,visible:true}}
 await loadReference(p.reference!.asset)
 const original=JSON.stringify(p), piece=paperOutline(p,patch), basePlan=await paperPdf(makePaperPlan({...p,layers:[patch]})).text()
 assert(near(piece.width,40)&&near(piece.height,30),'固定布片纸样尺寸')
 const canvas=(w=200,h=200)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d',{willReadFrequently:true});return c}
 const pixels=(c:HTMLCanvasElement)=>Array.from(c.getContext('2d')!.getImageData(0,0,c.width,c.height).data).join(',')
 const backing=canvas();drawArtboard(backing.getContext('2d')!,p.artboard,p.textiles,builtinTiles)
 const rendered=canvas(200,160);const painter=layerRenderer(p,builtinTiles)(patch);rendered.getContext('2d')!.translate(100,80);painter.draw(rendered.getContext('2d')!)
 for (const [w,h,u] of [[30,40,'cm'],[100,45,'cm'],[8.5,11,'inch']] as const) {
   const next=resizeArtwork(p,w*unitMM[u],h*unitMM[u]), size=physicalSize(next.artboard)
   assert(near(size.width,w*unitMM[u])&&near(size.height,h*unitMM[u]),'实际尺寸 '+w+'x'+h+u)
   assert(next.artboard.mmPerUnit===p.artboard.mmPerUnit && next.layers===p.layers && next.reference===p.reference && next.motifs===p.motifs,'元素、底稿或物理标尺被更改')
   assert(JSON.stringify(paperOutline(next,patch))===JSON.stringify(piece),'布片纸样被画板缩放')
   assert(await paperPdf(makePaperPlan({...next,layers:[patch]})).text()===basePlan,'调整画板改变了纸样PDF字节')
   const back=canvas();drawArtboard(back.getContext('2d')!,next.artboard,next.textiles,builtinTiles);assert(pixels(back)===pixels(backing),'底布纹理尺度或锚点改变')
   const layer=canvas(200,160);layer.getContext('2d')!.translate(100,80);layerRenderer(next,builtinTiles)(patch).draw(layer.getContext('2d')!);const a=rendered.getContext('2d')!.getImageData(0,0,200,160).data,b=layer.getContext('2d')!.getImageData(0,0,200,160).data;const differences=Array.from(a).flatMap((v,i)=>v!==b[i]?[{i,a:v,b:b[i]}]:[]);assert(differences.length===0,'已有布片纹理或针迹改变：'+differences.length+' channels '+JSON.stringify(differences.slice(0,5)))
   const saved=await readProject(new File([JSON.stringify({...next,artboard:{...next.artboard,sizeUnit:u,sizeRatioLocked:true}})],'尺寸.patchwork.json'))
   assert(near(physicalSize(saved.project.artboard).width,size.width)&&saved.project.artboard.sizeUnit===u&&saved.project.artboard.sizeRatioLocked===true,'尺寸设置重开错误')
   assert(JSON.stringify(saved.project.reference)===JSON.stringify(next.reference),'底稿参数重开错误')
   sizes.push({unit:u,width:w,height:h,logicalWidth:next.artboard.width,logicalHeight:next.artboard.height,mm:size,pieceMM:{width:piece.width,height:piece.height},identicalPdf:true,identicalTextureAndStitches:true})
 }
 checks.push('30×40 cm、100×45 cm、8.5×11 inch；保存重开、元素和参考底稿保持实际大小；布纹/针迹逐像素一致')
 for(const shape of Object.keys(CLOTH_SHAPES) as (keyof typeof CLOTH_SHAPES)[]) {
   const source={...p,artboard:{...p.artboard,shape}},next=resizeArtwork(source,300,400),size=physicalSize(next.artboard),frame=clothFrame(shape)
   assert(near(size.width,300)&&near(size.height,400),'非矩形外接尺寸 '+shape)
   assert(near(next.artboard.width*frame.width*(next.artboard.mmPerUnit??.25),300),'非矩形外接宽度换算 '+shape)
   if(shape!=='flat')assert(!!clothOutline(next.artboard),'非矩形轮廓丢失')
   assert(next.layers===p.layers&&next.reference===p.reference,'非矩形缩放元素')
 }
 checks.push('整幅、手裁、椭圆和波边布形按实际外接宽高换算')
 for(const version of [1,2,3,4,5,6,7]) {
   const source=JSON.parse(original);source.schemaVersion=version;delete source.artboard.mmPerUnit;delete source.artboard.sizeUnit;delete source.artboard.sizeRatioLocked
   if(version===1){source.patches=[source.layers[0]];delete source.layers;source.groups=[]}
   const legacy=readModel(source),resized=resizeArtwork(legacy,300,400)
   assert(near(physicalSize(legacy.artboard).width,180)&&legacy.artboard.mmPerUnit===.25,'旧工程默认标尺 v'+version)
   assert(isPatch(legacy.layers[0]) && near(physicalSize(resized.artboard).height,400) && paperOutline(resized,legacy.layers[0]).width===40,'旧工程改尺寸后的纸样 v'+version)
 }
 const calibrated={...p,artboard:{...p.artboard,mmPerUnit:.73}};assert(resizeArtwork(calibrated,1000,450).artboard.mmPerUnit===.73,'旧工程自定义物理标尺被覆盖')
 checks.push('v1—v7 旧工程缺省字段迁移、自定义物理标尺沿用')
 const shrunk=resizeArtwork(p,10,10);assert(shrunk.layers===p.layers&&shrunk.reference===p.reference,'缩小删除内容')
 let history=startHistory(p);history=historyReducer(history,{type:'edit',update:q=>resizeArtwork(q,1000,450)});assert(history.past.length===1,'一次应用产生多条历史');history=historyReducer(history,{type:'undo'});assert(history.present===p,'撤销尺寸');history=historyReducer(history,{type:'redo'});assert(near(physicalSize(history.present.artboard).width,1000),'重做尺寸')
 for(const [width,height] of [[0,1],[-1,1],[NaN,1],[Infinity,1],[1e8,1]]){let rejected=false;try{resizeArtwork(p,width,height)}catch{rejected=true}assert(rejected,'无效尺寸未拒绝')}
 assert(resizeArtwork(p,180,240)===p,'重复应用同一尺寸不应创建历史')
 checks.push('缩小保留全部内容、单次历史、撤销重做、无效和超限尺寸拒绝')
 const ref=p.reference!, r=canvas(500,600);drawReference(r.getContext('2d')!,ref);assert(!!referenceBounds(ref),'参考底稿边界未加载');const hidden=canvas(500,600);drawReference(hidden.getContext('2d')!,{...ref,visible:false});assert(hidden.getContext('2d')!.getImageData(0,0,500,600).data.every(v=>v===0),'隐藏底稿仍渲染');const shown=canvas(500,600);drawReference(shown.getContext('2d')!,{...ref,visible:true});assert(pixels(shown)===pixels(r),'显示后底稿位置或效果改变')
 checks.push('隐藏后无底稿像素、显示后逐像素恢复原有位置和效果')
 for(const id of ['a4','a3','letter'] as const){const plan=makePaperPlan(resizeArtwork(p,1000,450),id);assert(!plan.oversized.length,'回归样本纸样不应超大');const pdf=paperPdf(plan),text=await pdf.text();assert(text.includes('50 50 re S')&&text.includes('/PrintScaling /None')&&!text.includes('/Subtype /Image'),'物理校准或矢量PDF丢失');link('custom-'+id+'.pdf',pdf)}
 const edge={...p.artboard,finish:{mode:'sewn' as const,stitch:{...patch.stitch}}};assert(artboardNeedles(edge)&&artboardNeedles({...edge,...logicalSize(edge,300,400)}),'改尺寸后底布收边针迹失败')
 assert(JSON.stringify(p)===original,'验证修改源工程')
 checks.push('A4/A3/Letter矢量纸样、50mm校准框、物理打印比例、底布收边针迹')
 link('fixture.patchwork.json',new Blob([original],{type:'application/json'}))
 link('reference.png',await(await fetch(ref.asset.png)).blob())
 const report={passed:true,checks,sizes};document.getElementById('result')!.textContent=JSON.stringify(report,null,2);document.body.dataset.result='passed';link('report.json',new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
}
run().catch(error=>{document.body.dataset.result='failed';document.getElementById('result')!.textContent=String(error);console.error(error)})
