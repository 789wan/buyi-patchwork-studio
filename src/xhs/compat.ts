import 'core-js/modules/es.array.find-last-index.js'
// Load before catalog and Fabric evaluate on older WebViews.
import 'core-js/modules/es.array.at.js'
import 'core-js/modules/es.array.flat.js'
import 'core-js/modules/es.array.flat-map.js'
import 'core-js/modules/es.object.from-entries.js'
import 'core-js/modules/es.object.has-own.js'
import 'core-js/modules/es.promise.all-settled.js'
import 'core-js/modules/es.string.replace-all.js'
import 'core-js/modules/es.string.match-all.js'
import 'core-js/modules/es.promise.finally.js'
import 'core-js/modules/es.global-this.js'
import 'core-js/modules/web.structured-clone.js'
import 'core-js/modules/web.queue-microtask.js'
import Observer from 'resize-observer-polyfill'

if (!window.ResizeObserver) window.ResizeObserver = Observer as typeof ResizeObserver
const ctx = CanvasRenderingContext2D.prototype
if (!ctx.resetTransform) ctx.resetTransform = function(){ this.setTransform(1,0,0,1,0,0) }
if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function(){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result as ArrayBuffer)
    reader.onerror=()=>reject(reader.error)
    reader.readAsArrayBuffer(this)
  })
}
if (!Blob.prototype.text) Blob.prototype.text = async function(){
  return new TextDecoder().decode(await this.arrayBuffer())
}
if (!HTMLImageElement.prototype.decode) HTMLImageElement.prototype.decode=function(){
  return new Promise<void>((resolve,reject)=>{
    if(this.complete) return this.naturalWidth ? resolve() : reject(new Error('图片无法读取'))
    this.addEventListener('load',()=>resolve(),{once:true})
    this.addEventListener('error',()=>reject(new Error('图片无法读取')),{once:true})
  })
}

// Older WebViews can draw matrices but do not expose the current transform.
// Track changes only there, so compositing, texture sampling and stitches agree.
if (!ctx.getTransform) {
  type Context = CanvasRenderingContext2D
  const states=new WeakMap<Context,DOMMatrix[]>()
  const owners=new WeakMap<HTMLCanvasElement,Context>()
  function stack(c:Context){
    let s=states.get(c)
    if(!s){s=[new DOMMatrix()];states.set(c,s);owners.set(c.canvas,c)}
    return s
  }
  const {save,restore,scale,rotate,translate,transform,setTransform}=ctx
  ctx.getTransform=function(){return stack(this).at(-1)!.translate(0,0)}
  ctx.save=function(){save.call(this);stack(this).push(this.getTransform())}
  ctx.restore=function(){restore.call(this);if(stack(this).length>1)stack(this).pop()}
  function update(c:Context,m:DOMMatrix){const s=stack(c);s[s.length-1]=m}
  ctx.scale=function(x,y){scale.call(this,x,y);update(this,this.getTransform().scale(x,y))}
  ctx.rotate=function(a){rotate.call(this,a);update(this,this.getTransform().rotate(a*180/Math.PI))}
  ctx.translate=function(x,y){translate.call(this,x,y);update(this,this.getTransform().translate(x,y))}
  ctx.transform=function(a,b,c,d,e,f){
    transform.call(this,a,b,c,d,e,f)
    update(this,this.getTransform().multiply(new DOMMatrix([a,b,c,d,e,f])))
  }
  ctx.setTransform=function(this:Context,...args:unknown[]){
    const m=typeof args[0]==='number'?new DOMMatrix(args as number[]):DOMMatrix.fromMatrix(args[0] as DOMMatrix2DInit)
    Reflect.apply(setTransform,this,[m.a,m.b,m.c,m.d,m.e,m.f])
    update(this,m)
  }
  for(const name of ['width','height']){
    const prop=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,name)
    if(!prop?.configurable || !prop.set)continue
    Object.defineProperty(HTMLCanvasElement.prototype,name,{...prop,set(this:HTMLCanvasElement,n:number){
      prop.set!.call(this,n)
      const context=owners.get(this)
      if(context)states.delete(context)
    }})
  }
}
