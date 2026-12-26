// Texture pixels are not design units. Prefilter before minification, then
// compensate the pattern matrix to preserve the original logical repeat size.
interface Level { image: CanvasImageSource; width: number; height: number; pixels: ImageData }
const levels = new WeakMap<CanvasImageSource, Level[]>()
function size(image: CanvasImageSource) {
  const source=image as HTMLImageElement
  return {width:Number(source.naturalWidth || source.width),height:Number(source.naturalHeight || source.height)}
}
function firstLevel(source: CanvasImageSource, width: number, height: number): Level {
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(source,0,0)
  return {image:source,width,height,pixels:ctx.getImageData(0,0,width,height)}
}
function reduce(source: Level): Level {
  const width=Math.max(1,Math.floor(source.width/2)),height=Math.max(1,Math.floor(source.height/2))
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')!,pixels=ctx.createImageData(width,height)
  const sx=source.width/width,sy=source.height/height,input=source.pixels.data,output=pixels.data
  // Exact area weights, including odd dimensions and premultiplied alpha, avoid
  // browser/GPU dependent drawImage minification for imported PNG/JPEG textures.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const left=x*sx,right=(x+1)*sx,top=y*sy,bottom=(y+1)*sy
    let alpha=0,r=0,g=0,b=0
    for(let iy=Math.floor(top);iy<Math.min(source.height,Math.ceil(bottom));iy++)for(let ix=Math.floor(left);ix<Math.min(source.width,Math.ceil(right));ix++){
      const weight=(Math.min(right,ix+1)-Math.max(left,ix))*(Math.min(bottom,iy+1)-Math.max(top,iy))
      const i=(iy*source.width+ix)*4,a=input[i+3]*weight
      alpha+=a;r+=input[i]*a;g+=input[i+1]*a;b+=input[i+2]*a
    }
    const i=(y*width+x)*4
    if(alpha){output[i]=r/alpha;output[i+1]=g/alpha;output[i+2]=b/alpha}
    output[i+3]=alpha/(sx*sy)
  }
  ctx.putImageData(pixels,0,0)
  return {image:canvas,width,height,pixels}
}
export function texturePattern(context: CanvasRenderingContext2D, source: CanvasImageSource, logical = new DOMMatrix()) {
  const original=size(source),matrix=context.getTransform().multiply(logical)
  const scale=Math.min(Math.hypot(matrix.a,matrix.b),Math.hypot(matrix.c,matrix.d))
  let image=source
  if(scale>0 && scale<1 && original.width>1 && original.height>1){
    let chain=levels.get(source)
    if(!chain){chain=[firstLevel(source,original.width,original.height)];levels.set(source,chain)}
    const target=Math.ceil(Math.log2(1/scale))
    for(let level=1;level<=target;level++){
      if(Math.min(chain[level-1].width,chain[level-1].height)<=1)break
      if(!chain[level])chain.push(reduce(chain[level-1]))
      image=chain[level].image
    }
  }
  const pattern=context.createPattern(image,'repeat')
  if(pattern){const sampled=size(image);pattern.setTransform(logical.scale(original.width/sampled.width,original.height/sampled.height))}
  return pattern
}
