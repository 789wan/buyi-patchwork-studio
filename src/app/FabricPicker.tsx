import {useUpgrade} from '../xhs/Upgrade'
import {upgradeCatalog} from '../xhs/upgradeCatalog'
import { useId, useRef, type ChangeEvent } from 'react'
import type { CheckSettings, ClothFill, Textile } from '../editor/model'
import { Tool } from './Controls'
import { Icon } from './Icon'
import { ColorInput } from './DeskColorInput'

const fills = [
  { value: undefined, label: '布料图案' },
  { value: 'solid', label: '纯色填充' },
  { value: 'burlap', label: '素色粗麻' },
] as const

const palette = [
  ['亚麻白', '#ede1cd'], ['浅米杏', '#d7ba94'], ['鼠尾草绿', '#8b9b79'],
  ['陶土红', '#b67461'], ['雾霾蓝', '#8398a5'], ['可可棕', '#846d5c'],
] as const

export function FabricPicker({ target, textiles, selected, fill, color, check, onCheck, onCommit, onFill, onSelect, onColor, onImport }: {
  check?: CheckSettings
  onCheck?: (check: CheckSettings) => void
  onCommit?: () => void
  target: '底布' | '拼布'
  textiles: Textile[]
  selected?: string
  fill?: ClothFill
  color: string
  onFill: (fill?: ClothFill) => void
  onSelect: (id: string) => void
  onColor: (value: string) => void
  onImport?: (file: File) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const colorId = useId()
  const upgrade=useUpgrade()
  const checks = check ?? textiles.find(textile=>textile.id === selected)?.check

  function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) onImport?.(file)
  }

  return <div className="fabric-picker" aria-label={`${target}材质`}>
    <div className="surface-modes">
      {fills.map(({ value, label }) => <button type="button" key={label} aria-pressed={value === fill}
        onClick={() => onFill(value)}>{label}</button>)}
    </div>
    {fill ? <div className="surface-colors">
      <div className="surface-palette">
        {palette.map(([name, hex]) => <button type="button" className="surface-color" key={hex}
          aria-label={name} title={name} aria-pressed={color === hex} style={{ backgroundColor: hex }} onClick={() => onColor(hex)} />)}
      </div>
      <label className="color-row" htmlFor={colorId}><span>{target}颜色</span><span className="color-control">
        <input id={colorId} type="color" value={color} onInput={(event) => onColor(event.currentTarget.value)} />
        {color.toUpperCase()}
      </span></label>
    </div> : <>
      <div className="surface-grid">
        {textiles.map((textile) => <button type="button" key={textile.id} aria-label={textile.name} title={textile.name}
          aria-pressed={selected === textile.id} onClick={() => onSelect(textile.id)}>
          <span className="surface-swatch" style={{ backgroundImage: `url(${textile.tile})` }}>
            {selected === textile.id && <Icon name="check" size={12} />}
          </span>
          <small>{textile.name}</small>
        </button>)}
      </div>
      {import.meta.env.BUYI_FREE===true && <>
        {!!upgradeCatalog.fabrics.length && <div className="pro-fabric-grid" aria-label="高级版布料">
          {upgradeCatalog.fabrics.map(item=><button type="button" key={item.key} onClick={()=>upgrade.open(item.name)} aria-label={item.name+' · 高级版'}><Icon name="lock" size={14}/><span>{item.name}</span><small className="pro-mark">PRO</small></button>)}
        </div>}
        <button type="button" className="pro-import" onClick={()=>upgrade.open('自定义布料图片')}><Icon name="upload" size={16}/><span>使用自己的布料图片</span><span className="pro-mark">PRO</span></button>
      </>}
      {target === '拼布' && checks && onCheck && <div className="check-colors">
        <ColorInput label="格纹颜色" hexLabel="格纹颜色 HEX" color={checks.color} liveHex
          onPreview={color=>onCheck({...checks,color})} onCommit={onCommit ?? (()=>{})} />
        <ColorInput label="底布颜色" hexLabel="底布颜色 HEX" color={checks.background} liveHex
          onPreview={background=>onCheck({...checks,background})} onCommit={onCommit ?? (()=>{})} />
      </div>}
      {import.meta.env.BUYI_FREE !== true && onImport && <><Tool icon="upload" label={`导入${target}材质`} className="surface-import" showLabel onClick={() => input.current?.click()} />
      <input ref={input} type="file" aria-label={`${target}材质图片`} accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        onChange={importFile} hidden /></>}
    </>}
  </div>
}
