import { isLettering, isPatch, type Layer, type ModeSettings, type PresentationMode, type Textile, type FabricSettings, type StitchSettings } from './model'

export function presentationMode(layer: Layer): PresentationMode {
  return layer.presentation ?? (isPatch(layer) && layer.stitch.enabled === false ? 'patchwork' : 'applique')
}

export function modeSettings(layer: Layer, mode = presentationMode(layer), textiles: readonly Textile[] = []): ModeSettings {
  const saved = layer.modeSettings?.[mode]
  if (saved) return saved
  const fabric = isPatch(layer) ? layer.fabric : undefined
  const current = layer.presentation ? layer.modeSettings?.[layer.presentation] : undefined
  const designFabric = current?.fabric ?? fabric
  const textile = textiles.find(item => item.id === designFabric?.textileId)
  const designColor = layer.embroidery?.color ?? (isPatch(layer)
    ? (!designFabric?.fill ? designFabric?.check?.color : undefined) ?? designFabric?.color ?? textile?.representativeColor ?? layer.stitch.color
    : layer.vectorStroke?.color ?? layer.stitch.color)
  return {
    fabric,
    stitch: { ...layer.stitch, inset: isPatch(layer) ? layer.stitch.inset : 0,
      ...(mode === 'thread' ? { ...current?.stitch, enabled: true, color: designColor, inset: 0 } : {}),
      ...(mode === 'applique' && isPatch(layer) ? { enabled: true } : {}),
    },
  }
}

export function switchPresentation(layer: Layer, mode: PresentationMode, textiles: readonly Textile[]): Layer {
  if (isLettering(layer) || layer.presentation === mode) return layer
  return { ...layer, presentation: mode,
    modeSettings: { ...layer.modeSettings, [mode]: structuredClone(modeSettings(layer, mode, textiles)) } }
}

export function presentationFabric(layer: Layer) {
  return isPatch(layer) ? layer.presentation ? modeSettings(layer).fabric ?? layer.fabric : layer.fabric : undefined
}

export function presentationStitch(layer: Layer) {
  return layer.presentation ? modeSettings(layer).stitch : layer.stitch
}

export function editModeFabric(layer: Layer, change: Partial<FabricSettings>): Layer {
  if (!isPatch(layer)) return layer
  if (!layer.presentation) return { ...layer, fabric: { ...layer.fabric, ...change } }
  const settings = modeSettings(layer)
  return { ...layer, modeSettings: { ...layer.modeSettings,
    [layer.presentation]: { ...settings, fabric: { ...presentationFabric(layer)!, ...change } } } }
}

export function editModeStitch(layer: Layer, change: Partial<StitchSettings>): Layer {
  if(isLettering(layer))return { ...layer, stitch: { ...layer.stitch, ...(change.color ? {color:change.color} : {}), kind:'running', gap:0 } }
  if (!layer.presentation) {
    if (isPatch(layer)) return { ...layer, stitch: { ...layer.stitch, ...change } }
    return { ...layer, stitch: { ...layer.stitch, ...change } }
  }
  const settings = modeSettings(layer)
  return { ...layer, modeSettings: { ...layer.modeSettings,
    [layer.presentation]: { ...settings, stitch: { ...settings.stitch, ...change } } } }
}

export function textileDependencies(layers: Layer[]) {
  return new Set(layers.flatMap(layer => [
    ...(isPatch(layer) ? [layer.fabric.textileId] : []),
    ...Object.values(layer.modeSettings ?? {}).flatMap(settings => settings?.fabric ? [settings.fabric.textileId] : []),
  ]))
}
