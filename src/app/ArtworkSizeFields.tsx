import { useEffect, useId, useRef, useState } from 'react'
import type { Artboard } from '../editor/model'
import { physicalSize, unitMM } from '../editor/physical'
import type { SizeUnit } from '../editor/model'
import { Tool } from './Controls'

type Axis = 'width' | 'height'
const sizeText = (value: number) => Number.isFinite(value) && value > 0 ? Number(value.toPrecision(12)).toString() : ''

export function ArtworkSizeFields({ board, onSettings, onApply }: {
  board: Artboard
  onSettings: (settings: Pick<Artboard, 'sizeUnit' | 'sizeRatioLocked'>) => void
  onApply: (widthMM: number, heightMM: number) => void
}) {
  const actual = physicalSize(board), unit = board.sizeUnit ?? 'cm', locked = board.sizeRatioLocked ?? false
  const [draft, setDraft] = useState({ width: sizeText(actual.width / unitMM[unit]), height: sizeText(actual.height / unitMM[unit]) })
  // Keep full precision millimetres between unit switches; display rounding never changes the size.
  const millimetres = useRef(actual), ratio = useRef(actual.width / actual.height)
  const [error, setError] = useState('')
  const errorId = useId()
  useEffect(() => {
    millimetres.current = actual
    ratio.current = actual.width / actual.height
    setDraft({ width: sizeText(actual.width / unitMM[unit]), height: sizeText(actual.height / unitMM[unit]) })
    setError('')
  }, [actual.width, actual.height])
  useEffect(() => {
    setDraft({ width: sizeText(millimetres.current.width / unitMM[unit]), height: sizeText(millimetres.current.height / unitMM[unit]) })
  }, [unit])
  useEffect(() => {
    if (locked && millimetres.current.width > 0 && millimetres.current.height > 0) ratio.current = millimetres.current.width / millimetres.current.height
  }, [locked])
  function change(axis: Axis, text: string) {
    setError('')
    const value = text.trim() ? Number(text) * unitMM[unit] : NaN
    const next = { ...draft, [axis]: text }
    millimetres.current = { ...millimetres.current, [axis]: value }
    if (locked && Number.isFinite(value) && value > 0) {
      const other = axis === 'width' ? 'height' : 'width'
      const linked = axis === 'width' ? value / ratio.current : value * ratio.current
      millimetres.current[other] = linked
      next[other] = sizeText(linked / unitMM[unit])
    }
    setDraft(next)
  }
  return <form className="artwork-size-fields" onSubmit={event => {
    event.preventDefault()
    const { width, height } = millimetres.current
    if (![width, height].every(value => Number.isFinite(value) && value > 0)) {
      setError('宽度和高度都需要填写有效的正数。'); return
    }
    try { onApply(width, height); setError('') }
    catch (error) { setError(error instanceof Error ? error.message : '无法应用尺寸。') }
  }}>
    <label className="size-unit">尺寸单位<select aria-label="作品尺寸单位" value={unit}
      onChange={event => onSettings({ sizeUnit: event.currentTarget.value as SizeUnit })}>
      <option value="cm">cm（厘米）</option><option value="mm">mm（毫米）</option><option value="inch">inch（英寸）</option>
    </select></label>
    <div className="mm-inputs">{(['width', 'height'] as const).map(axis => <label key={axis}>
      {axis === 'width' ? '宽度' : '高度'}<span>{unit}</span>
      <input type="number" inputMode="decimal" step="any" aria-label={'作品' + (axis === 'width' ? '宽度' : '高度')}
        aria-invalid={!!error} aria-describedby={error ? errorId : undefined} value={draft[axis]} onChange={event => change(axis, event.currentTarget.value)} />
    </label>)}</div>
    <Tool icon={locked ? 'lock' : 'unlock'} label={locked ? '解锁宽高比例' : '锁定宽高比例'} showLabel pressed={locked}
      className="size-ratio" onClick={() => onSettings({ sizeRatioLocked: !locked })} />
    <button type="submit" className="tool apply-size">应用尺寸</button>
    {error && <p className="size-error" id={errorId} role="alert">{error}</p>}
    <p className="quiet">以底布外接宽高为准。已有元素和纹理保持实际大小，超出边界的内容仍会保留。</p>
  </form>
}
