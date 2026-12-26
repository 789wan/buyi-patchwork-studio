const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)}
const tick=()=>new Promise(r=>setTimeout(r,55))
async function run(){
 const reports:unknown[]=[]
 for(const [width,height]of [[1280,800],[1024,650],[800,550],[390,844],[700,800]]){
  const iframe=document.createElement('iframe');iframe.style.width=width+'px';iframe.style.height=height+'px';iframe.style.border='0';const loaded=new Promise(r=>iframe.onload=r);iframe.src='/?stable-workspace='+width;document.getElementById('frames')!.append(iframe);await loaded
  const doc=iframe.contentDocument!;for(let i=0;i<50&&!doc.querySelector('canvas[aria-label="布艺编辑画板"]');i++)await tick();await tick()
  if(width===1280){
   const button=(name:string)=>Array.from(doc.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name)!
   button('绣字').click();await tick()
   const input=doc.querySelector('textarea')!
   input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,keyCode:229,bubbles:true}));await tick();assert(doc.querySelector('textarea'),'中文组合输入误关闭绣字面板')
   const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!
   set.call(input,'守拙 Hello 2026');input.dispatchEvent(new Event('input',{bubbles:true}));await tick();button('生成绣字').click()
   for(let i=0;i<50&&!doc.querySelector('.selected-name');i++)await tick();await tick();assert(doc.querySelector('.selected-name'),'实际绣字未生成')
   assert(!Array.from(doc.querySelectorAll('button')).some(b=>b.textContent?.trim()==='茎绣'),'绣字属性不应显示针法选择');button('陶土红线').click();await tick()
  }
  const colored=()=>{const c=doc.querySelector('canvas.lower-canvas') as HTMLCanvasElement,d=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;let minX=c.width,minY=c.height,maxX=0,maxY=0,count=0;for(let i=0;i<d.length;i+=4)if(d[i]>d[i+1]*1.45&&d[i]>d[i+2]*1.45){const x=i/4%c.width,y=Math.floor(i/4/c.width);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);count++}return{minX,minY,maxX,maxY,count}}
  let inkBefore=width===1280?colored():undefined
  if(inkBefore)for(let i=0;i<80&&!inkBefore.count;i++){await tick();inkBefore=colored()}
  if(inkBefore)assert(inkBefore.count>0,'画板没有真实针迹像素')
  const canvas=doc.querySelector('canvas[aria-label="布艺编辑画板"]')!,first=canvas.getBoundingClientRect(),states:unknown[]=[]
  assert(Math.abs(first.x+first.width/2-width/2)<.6,width+'视口画布没有水平居中')
  for(const name of ['手绘布片','移动','手绘缝线','底布','属性','绣字','图层','灵感','移动']){
   const button=Array.from(doc.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name);assert(button,'找不到工具 '+name);button!.click();await tick();const current=canvas.getBoundingClientRect(),delta=Math.max(Math.abs(first.x-current.x),Math.abs(first.y-current.y),Math.abs(first.width-current.width),Math.abs(first.height-current.height))
   assert(delta<.05,width+'视口切换'+name+'发生跳动 '+delta);const ink=inkBefore?colored():undefined;if(ink&&inkBefore)assert(Math.max(Math.abs(ink.minX-inkBefore.minX),Math.abs(ink.maxX-inkBefore.maxX),Math.abs(ink.minY-inkBefore.minY),Math.abs(ink.maxY-inkBefore.maxY))<=1,'切换工具时文字本身发生移动');states.push({name,delta,ink})
  }
  reports.push({width,height,inkBefore,canvas:{x:first.x,y:first.y,width:first.width,height:first.height},states});iframe.remove()
 }
 document.getElementById('result')!.textContent=JSON.stringify({passed:true,reports,kind:'same-origin iframe viewport simulation'},null,2);document.body.dataset.result='passed'
}
run().catch(e=>{document.getElementById('result')!.textContent=String(e);document.body.dataset.result='failed';throw e})
