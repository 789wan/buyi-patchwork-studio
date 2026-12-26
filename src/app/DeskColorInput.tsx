import { useState } from 'react'

export function ColorInput({ color, onPreview, onCommit, label, hexLabel, liveHex = false }: {
  liveHex?: boolean
  label: string
  hexLabel: string
  color: string
  onPreview: (color: string) => void
  onCommit: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function finishHex() {
    const hex = draft?.trim().replace(/^#/, '')
    if (hex && /^[0-9a-f]{6}$/i.test(hex)) onPreview('#' + hex.toLowerCase())
    setDraft(null)
    onCommit()
  }

  return <div className="color-row"><span>{label}</span><span className="color-control">
    <input type="color" aria-label={label} value={color}
      onInput={(event) => { setDraft(null); onPreview(event.currentTarget.value) }} onChange={onCommit} onBlur={onCommit} />
    <input className="hex-color" aria-label={hexLabel} title="输入六位十六进制色值"
      maxLength={7} spellCheck={false} value={draft ?? color.toUpperCase()}
      onChange={(event) => {
        const value=event.currentTarget.value
        setDraft(value)
        if (liveHex && /^#?[0-9a-f]{6}$/i.test(value)) onPreview('#'+value.replace(/^#/,'').toLowerCase())
      }} onBlur={finishHex}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
  </span></div>
}

export function DeskColorInput(props: {color:string; onPreview:(color:string)=>void; onCommit:()=>void}) {
  return <ColorInput {...props} label="自定义桌面色" hexLabel="桌面十六进制色值" />
}
