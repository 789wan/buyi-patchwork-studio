import { PRESENTATION_MODES, PRESENTATION_NAMES, type Layer, type PresentationMode, type EmbroiderySettings } from '../editor/model'
import { presentationMode } from '../editor/presentation'

export function PresentationControls({ layers, onMode, onEmbroidery, onPath }: {
  layers: Layer[]
  onMode: (mode: PresentationMode) => void
  onEmbroidery: (change: Partial<EmbroiderySettings>) => void
  onPath: (id: string, enabled: boolean) => void
}) {
  if (!layers.length) return null
  const first = presentationMode(layers[0])
  const mixed = layers.some(layer => presentationMode(layer) !== first)
  const layer = layers.length === 1 ? layers[0] : undefined
  return <section className="properties presentation-controls">
    <div className="property-heading"><h3>表现形式</h3><span>{mixed ? '混合' : PRESENTATION_NAMES[first]}</span></div>
    <div className="surface-modes" aria-label="表现形式">
      {PRESENTATION_MODES.map(mode => <button key={mode} type="button" aria-pressed={!mixed && first === mode}
        onClick={() => onMode(mode)}>{PRESENTATION_NAMES[mode]}</button>)}
    </div>
    {layer?.presentation === 'thread' && <div className="embroidery-controls">
      <label><input type="checkbox" checked={layer.embroidery?.enabled !== false}
        onChange={event => onEmbroidery({ enabled: event.currentTarget.checked })} />显示本元素针迹</label>
      <label>路径用途 <select aria-label="路径用途" value={layer.embroidery?.role ?? ('motifId' in layer ? 'outline' : 'open')}
        onChange={event => onEmbroidery({ role: event.currentTarget.value as EmbroiderySettings['role'] })}>
        <option value="outline">轮廓</option><option value="decoration">内部装饰</option>
        <option value="open">独立开放路径</option><option value="auxiliary">辅助路径</option>
      </select></label>
      <label><input type="checkbox" checked={layer.embroidery?.occlusion === 'all'}
        onChange={event => onEmbroidery({ occlusion: event.currentTarget.checked ? 'all' : 'visible' })} />显示被遮挡的轮廓</label>
      {layer.embroidery?.paths?.map(path => <label key={path.id}><input type="checkbox" checked={path.enabled}
        onChange={event => onPath(path.id, event.currentTarget.checked)} />{path.name}</label>)}
    </div>}
  </section>
}
