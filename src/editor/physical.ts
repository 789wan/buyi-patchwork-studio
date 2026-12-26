import { clothFrame } from '../geometry/cloth'
import { DEFAULT_MM_PER_UNIT, LIMITS, type Artboard, type Project, type SizeUnit } from './model'
export { DEFAULT_MM_PER_UNIT } from './model'

// A design unit is independent of CSS pixels, device pixels and the editor viewport.
export const mmPerUnit = (board:Artboard) => board.mmPerUnit ?? DEFAULT_MM_PER_UNIT
export const mmText = (value:number) => Number(value.toFixed(2)).toString()
export const unitMM: Record<SizeUnit, number> = { cm: 10, mm: 1, inch: 25.4 }

export function physicalSize(board: Artboard) {
  const frame = clothFrame(board.shape)
  const unit = mmPerUnit(board)
  return { width: board.width * frame.width * unit, height: board.height * frame.height * unit }
}

export function logicalSize(board: Artboard, widthMM: number, heightMM: number) {
  const frame = clothFrame(board.shape)
  const unit = mmPerUnit(board)
  return { width: widthMM / (frame.width * unit), height: heightMM / (frame.height * unit) }
}

// Resize the boundary, keeping the physical scale and every existing layer/reference unchanged.
export function resizeArtwork(project: Project, widthMM: number, heightMM: number): Project {
  const size = logicalSize(project.artboard, widthMM, heightMM)
  if (![widthMM, heightMM, size.width, size.height].every(value => Number.isFinite(value) && value > 0) ||
      Math.max(size.width, size.height) > LIMITS.artboard) {
    const maximum = physicalSize({ ...project.artboard, width: LIMITS.artboard, height: LIMITS.artboard })
    throw new Error('请输入有效的正数；当前布形最大宽度为 ' + mmText(maximum.width) + ' mm，最大高度为 ' + mmText(maximum.height) + ' mm。')
  }
  const board = project.artboard
  if (Math.abs(size.width - board.width) <= Math.max(1, board.width) * 1e-12 &&
      Math.abs(size.height - board.height) <= Math.max(1, board.height) * 1e-12) return project
  return { ...project, artboard: { ...board, ...size } }
}
