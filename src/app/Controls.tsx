import {useUpgrade} from '../xhs/Upgrade'
import {upgradeCatalog} from '../xhs/upgradeCatalog'
import { useId, type MouseEventHandler, type ReactNode } from 'react'
import { prepareMotif } from '../geometry/paths'
import { Icon, type IconName } from './Icon'
import { LIMITS, STITCH_NAMES, type Motif, type StitchKind, type Textile, type ThreadOptions } from '../editor/model'

export function Tool({ icon, label, onClick, disabled, className = '', showLabel = false, pressed }: {
  icon: IconName
  label: string
  onClick: MouseEventHandler<HTMLButtonElement>
  disabled?: boolean
  className?: string
  showLabel?: boolean
  pressed?: boolean
}) {
  return <button type="button" className={`tool ${className}`} title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    <Icon name={icon} />{showLabel && <span>{label}</span>}
  </button>
}

export function Slider({ label, value, min, max, step = 1, disabled, format, onChange, onCommit }: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  disabled?: boolean
  format: (value: number) => string
  onChange: (value: number) => void
  onCommit: () => void
}) {
  const id = useId()
  return <div className="slider">
    <div className="slider-head"><label htmlFor={id}>{label}</label><output htmlFor={id}>{format(value)}</output></div>
    <input id={id} type="range" disabled={disabled} min={min} max={max} step={step} value={value}
      onChange={(event) => onChange(event.currentTarget.valueAsNumber)} onKeyUp={onCommit} onBlur={onCommit}
      style={{ background: `linear-gradient(to right, var(--slider-fill) ${(value - min) / (max - min) * 100}%, var(--slider-track) 0)` }} />
  </div>
}

export function MotifThumbnail({ motif, textile }: { motif: Motif; textile?: Textile }) {
  const id = useId()
  const { width, height } = prepareMotif(motif)
  const frame = Math.max(width, height)
  return <svg className="motif-svg" viewBox={`${-frame * 0.62} ${-frame * 0.62} ${frame * 1.24} ${frame * 1.24}`} aria-hidden="true">
    {textile && <defs><pattern id={id} patternUnits="userSpaceOnUse" width="80" height="80">
      <image href={textile.tile} width="80" height="80" />
    </pattern></defs>}
    <path d={motif.path} fill={textile ? `url(#${id})` : '#b9ba9c'} fillRule={motif.fillRule} />
    <path d={motif.path} fill="none" stroke="rgba(74,53,30,0.24)" strokeWidth={frame * 0.019} />
  </svg>
}

const stitchMarks: Record<StitchKind, ReactNode> = {
  blanket: <path d="M4 14h39M7 14V4m10 10V4m10 10V4m10 10V4" />,
  running: <path d="M4 10h6m5 0h6m5 0h6m5 0h6" />,
  back: <><path d="M4 10h39"/><path d="M12 8v4m9-4v4m9-4v4m9-4v4" opacity=".55"/></>,
  stem: <path d="M4 13q8-7 15-2m-7 2q8-7 15-2m-7 2q8-7 15-2m-7 2q8-7 15-2" />,
  chain: <><path d="M5 10c0-5 11-5 11 0S5 15 5 10Zm13 0c0-5 11-5 11 0s-11 5-11 0Zm13 0c0-5 11-5 11 0s-11 5-11 0Z"/></>,
  satin: <path d="m7 14 5-8m0 8 5-8m0 8 5-8m0 8 5-8m0 8 5-8m0 8 5-8m0 8 5-8" />,
  overcast: <><path d="M4 10h39" opacity=".26"/><path d="m6 15 5-10m5 10 5-10m5 10 5-10m5 10 5-10"/></>,
}

export function StitchPicker<T extends StitchKind>({ active, kinds, onChange }: {
  active: T
  kinds: readonly T[]
  onChange: (value: T) => void
}) {
  const upgrade=useUpgrade()
  const locked=import.meta.env.BUYI_FREE===true?upgradeCatalog.stitches.filter(kind=>!kinds.includes(kind as T)):[]
  return <div className={'stitch-options'}>
    {kinds.map((kind) =>
      <button type="button" key={kind} aria-pressed={active === kind} onClick={() => onChange(kind)}
        title={kind === 'overcast' ? 'Whip Stitch · 斜卷针（包边针）' : kind === 'blanket' ? 'Blanket Stitch · 毛毯绣／锁边针' : undefined}>
        <svg width="43" height="18" viewBox="0 0 47 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">{stitchMarks[kind]}</svg>
        <span>{STITCH_NAMES[kind]}</span>
      </button>)}
    {locked.map(kind=><button type="button" className="pro-stitch" key={kind} aria-label={STITCH_NAMES[kind]+' · 高级版'} onClick={()=>upgrade.open(STITCH_NAMES[kind])}>
      <svg width="43" height="18" viewBox="0 0 47 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">{stitchMarks[kind]}</svg>
      <span>{STITCH_NAMES[kind]} <small className="pro-mark">PRO</small></span>
    </button>)}
  </div>
}

const threadPalette = [
  ['陶土红线', '#a4503c'], ['奶油白线', '#f5e5ba'], ['苔草绿线', '#5b6d49'],
  ['姜黄线', '#b18443'], ['靛蓝线', '#4b647a'], ['可可棕线', '#715447'],
] as const

export const units = (value: number) => `${Number(value.toFixed(2))} px`

export function ThreadControls({ thread, onChange, onCommit, palette = false, fixedStitch = false }: {
  thread: ThreadOptions
  onChange: (change: Partial<ThreadOptions>, preview?: boolean) => void
  onCommit: () => void
  palette?: boolean
  fixedStitch?: boolean
}) {
  return <>
    <label className="color-row"><span>线色</span><span className="color-control">
      <input aria-label="线色" type="color" value={thread.color}
        onInput={(event) => onChange({ color: event.currentTarget.value }, true)} onChange={onCommit} onBlur={onCommit} />
      {thread.color.toUpperCase()}
    </span></label>
    {palette && <div className="thread-palette" aria-label="常用绣线颜色">
      {threadPalette.map(([name, color]) => <button type="button" key={color} title={name} aria-label={name}
        aria-pressed={thread.color.toLowerCase() === color} style={{ backgroundColor: color }} onClick={() => onChange({ color })} />)}
    </div>}
    {!fixedStitch && <><Slider label="线粗" value={thread.width} {...LIMITS.strokeWidth} step={0.05} format={units}
      onChange={(width) => onChange({ width }, true)} onCommit={onCommit} />
    <Slider label="针长" value={thread.length} {...LIMITS.stitchLength} format={units}
      onChange={(length) => onChange({ length }, true)} onCommit={onCommit} />
    <Slider label="间距" value={thread.gap} {...LIMITS.stitchGap} step={0.5} format={units}
      onChange={(gap) => onChange({ gap }, true)} onCommit={onCommit} /></>}
  </>
}
