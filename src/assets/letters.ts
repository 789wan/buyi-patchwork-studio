import { newId, type Artboard, type LineStitchSettings, type StitchedLine } from '../editor/model'
import { normalizePath } from '../geometry/paths'

import { letterPaths as lettering } from '../resources/library'

export const alphabet = Object.keys(lettering) as (keyof typeof lettering)[]
export function letterPath(letter: keyof typeof lettering) { return lettering[letter] }

export function makeLetters(text: string, board: Artboard, style: LineStitchSettings): StitchedLine[] {
  const characters = Array.from(text.trim().toUpperCase())
  if (!characters.length || characters.some((char) => char !== ' ' && !Object.hasOwn(lettering, char))) return []
  const scale = Math.min(1.18, board.width * .82 / (characters.length * 43))
  const left = (board.width - (characters.length - 1) * 43 * scale) / 2
  return characters.flatMap((character, index) => {
    if (character === ' ') return []
    const letter = character as keyof typeof lettering
    const geometry = { path: normalizePath(lettering[letter], new DOMMatrix(), false).path }
    return [{
      type: 'stitch-line' as const, id: newId(), name: `绣字 ${letter}`, geometry,
      transform: {
        x: left + index * 43 * scale, y: board.height * .81 + Math.sin(index * 2.4) * 1.6 * scale,
        scale, angle: Math.sin(index * 1.7) * 2.5, flipX: false, flipY: false,
      },
      stitch: { ...style, kind: 'back' as const, width: 2.65, length: 5, gap: .5 },
    }]
  })
}
