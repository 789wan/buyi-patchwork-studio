type Rect = {width:number;height:number;bottom:number}
interface WindowInfo {
  windowHeight:number
  safeArea?: {top:number;bottom:number}
  menuButtons?:Record<string,Rect>
}
type Result = {
  miniToolEnv?:{buildVersion:number;userDataPath?:string;windowInfo?:WindowInfo}
  filePath:string; keys:string[]; data:string; usedBytes:number;limitBytes:number
  readChunkMaxBytes:number;writeChunkMaxBytes:number;bytesRead:number;eof:boolean
} & WindowInfo
type SDK = Record<string,(args?:object)=>Promise<Result>>
const currentSDK = ()=> (window as Window & {xhs?:{miniTool?:SDK}}).xhs?.miniTool
export const has = (method:string)=>typeof currentSDK()?.[method]==='function'
export async function call(method:string,args?:object) {
  const sdk=currentSDK()
  if(!sdk || typeof sdk[method]!=='function') throw Error('当前环境不支持此功能，请在新版小红书打开。')
  try { return await (args ? sdk[method](args) : sdk[method]()) }
  catch(e) {
    if(method==='navigateToMiniTool')throw Error('暂时无法打开高级版，请稍后再试。')
    throw Error((e as {errMsg?:string})?.errMsg || '小红书接口调用失败，请稍后重试。') }
}
export async function environment(){
  const env=(await call('getLaunchOptions')).miniToolEnv
  const version=env && Number.isSafeInteger(env.buildVersion) ? Math.floor(env.buildVersion/1000) : 0
  return {version,root:env?.userDataPath,info:env?.windowInfo}
}
export async function layout(){
  const {version,info}=await environment()
  const apply=(data:WindowInfo)=>{
    const top=Object.values(data.menuButtons??{}).reduce((y,r)=>r?.width>0 && r.height>0 ? Math.max(y,r.bottom):y,data.safeArea?.top??0)
    const bottom=data.safeArea ? Math.max(0,data.windowHeight-data.safeArea.bottom) : 0
    document.documentElement.style.setProperty('--x-top',top+'px')
    document.documentElement.style.setProperty('--x-bottom',bottom+'px')
  }
  if(info) apply(info)
  if(version>=9490 && has('getWindowInfo')) apply(await call('getWindowInfo'))
}
export type MediaAction = 'album'|'share'|'note'|'preview'
export async function media(blob:Blob,action:MediaAction){
  const uri=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(Error('无法读取作品图片'))
    reader.readAsDataURL(blob)
  })
  if(action==='preview')return uri
  if(action==='share' && (await environment()).version<9530)throw Error('分享需要新版小红书全屏打开。')
  const filePath=blob.size>512*1024 && has('writeTempFile') ? (await call('writeTempFile',{data:uri})).filePath : uri
  if(!filePath) throw Error('无法准备图片。')
  if(action==='album') await call('saveImageToPhotosAlbum',{filePath})
  if(action==='note') await call('postNote',{mediaInfo:{image_resources:[{url:filePath}]}})
  if(action==='share'){
    await call('share',{type:'image',image_resource:filePath})
  }
}
