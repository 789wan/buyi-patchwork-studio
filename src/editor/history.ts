import type { Project } from './model'

interface History {
  past: Project[]
  present: Project
  future: Project[]
  preview?: Project
}

type Action =
  | { type: 'edit'; update: (project: Project) => Project; preview?: boolean }
  | { type: 'commitPreview' | 'undo' | 'redo' }
  | { type: 'replace'; project: Project }

export function startHistory(project: Project): History {
  return { past: [], present: project, future: [] }
}

function commit(history: History, present: Project): History {
  if (present === history.present) return { ...history, preview: undefined }
  const past = [...history.past.slice(-49), history.present]
  // Slider and drawing edits share one bitmap. Bound retention across repeated replacements.
  const assets = new Set([present.reference?.asset].filter(Boolean))
  for (let i = past.length - 1; i >= 0; i--) {
    const asset = past[i].reference?.asset
    if (asset) assets.add(asset)
    if (assets.size > 4) {
      past.splice(0, i + 1)
      break
    }
  }
  return {
    past,
    present,
    future: [],
  }
}

export function historyReducer(history: History, action: Action): History {
  switch (action.type) {
    case 'edit': {
      const next = action.update(history.preview ?? history.present)
      return action.preview ? { ...history, preview: next } : commit(history, next)
    }
    case 'commitPreview':
      return history.preview ? commit(history, history.preview) : history
    case 'undo': {
      const previous = history.past.at(-1)
      if (!previous) return { ...history, preview: undefined }
      return {
        past: history.past.slice(0, -1),
        present: previous,
        future: [history.present, ...history.future],
      }
    }
    case 'redo': {
      const [next, ...future] = history.future
      if (!next) return { ...history, preview: undefined }
      return { past: [...history.past, history.present], present: next, future }
    }
    case 'replace':
      return startHistory(action.project)
  }
}
