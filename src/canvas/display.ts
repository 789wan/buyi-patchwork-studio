export const pixelRatio = () => Math.max(1, window.devicePixelRatio || 1)

// Browser zoom / moving between displays can change DPR without resizing the host.
export function watchPixelRatio(onChange: () => void) {
  let ratio=pixelRatio(), query:MediaQueryList
  const update=()=>{
    const next=pixelRatio()
    if(next===ratio)return
    ratio=next;arm();onChange()
  }
  const detach=()=>query.removeEventListener ? query.removeEventListener('change',update) : query.removeListener(update)
  const arm=()=>{
    if(query) detach()
    query=window.matchMedia(`(resolution: ${ratio}dppx)`)
    if(query.addEventListener) query.addEventListener('change',update)
    else query.addListener(update)
  }
  arm();window.addEventListener('resize',update)
  return ()=>{detach();window.removeEventListener('resize',update)}
}
