import type { ReactNode } from 'react'

const icons = {
  paper: <><path d="M14 3H5v18h14V8zM14 3v5h5"/><path d="M8 12h8M8 16h5"/></>,
  text: <><path d="M4 5h16M12 5v15M8 20h8M4 5v3m16-3v3"/></>,
  newFile: <><path d="M13 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9zM13 3v6h6m-7 3v6m-3-3h6"/></>,
  settings: <><path d="M4 7h8m4 0h4M4 17h3m4 0h9"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></>,
  scissors: <><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></>,
  logo: <><path d="M19 5L5 19"/><circle cx="17.5" cy="6.5" r="1.5"/><path d="M6 18c4 2 9-1 11-5s-2-7-6-5"/></>,
  undo: <><path d="M9 5 4 10l5 5"/><path d="M4 10h10a5 5 0 0 1 0 10h-3"/></>,
  redo: <><path d="m15 5 5 5-5 5"/><path d="M20 10H10a5 5 0 0 0 0 10h3"/></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1m-2 9H5a2 2 0 0 1-2-2v-7h18l-2 9Z"/>,
  save: <><path d="M5 4h12l3 3v13H4V4h1Z"/><path d="M8 4v5h7V4m-7 16v-7h8v7"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/></>,
  layers: <><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></>,
  shapes: <><circle cx="7" cy="7" r="3.1"/><rect x="14" y="4" width="6" height="6" rx="1"/><path d="m4 19 3.5-6 3.5 6H4Zm13-6 4 3.5-4 3.5-4-3.5 4-3.5Z"/></>,
  cloth: <><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 4v16M15 4v16M4 9h16M4 15h16" opacity="0.5"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  flipX: <><path d="M12 3v18M9 6l-6 6 6 6V6Zm6 0 6 6-6 6V6Z"/></>,
  flipY: <><path d="M3 12h18m-15-3 6-6 6 6H6Zm0 6 6 6 6-6H6Z"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,
  unlock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.7-1.5M12 14v3"/></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  eyeOff: <><path d="m3 3 18 18M9 5.5a10 10 0 0 1 3-.5c6.4 0 10 7 10 7a19 19 0 0 1-3.3 4.1M6 7C3.4 9.2 2 12 2 12s3.6 7 10 7a12 12 0 0 0 4.7-1M10 10a3 3 0 0 0 4 4"/></>,
  trash: <><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></>,
  up: <path d="M12 19V5m-6 6 6-6 6 6"/>,
  down: <path d="M12 5v14m6-6-6 6-6-6"/>,
  needle: <><path d="M18 4L6 16"/><path d="M4 20c3-2 6-1 9-3s5-4 7-3" strokeDasharray="2.5 2.5"/></>,
  pencil: <><path d="m4 20 1.3-5.1L16.7 3.5l3.8 3.8L9.1 18.7 4 20Zm10.4-14.2 3.8 3.8"/><path d="M13 20h7"/></>,
  cursor: <><path d="M5 3l14 9-7 2-3 7z"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  reset: <><path d="M4 11a8 8 0 1 1 3 7m-3-7V5m0 6h6"/></>,
  frame: <><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><rect x="8" y="8" width="8" height="8" rx="1"/></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof icons

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>
}
