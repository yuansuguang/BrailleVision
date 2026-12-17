import type { ReactNode } from 'react'

const paths: Record<string, ReactNode> = {
  camera: <><path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.3"/></>,
  upload: <><path d="M12 16V3m-4 4 4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 16-5-5L6 21"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  edit: <><path d="m14 6 4 4M4 20l4.5-1L20 7.5 16.5 4 5 15.5Z"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  arrow: <path d="M7 17 17 7M7 7h10v10"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  guide: <><circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.9 2.9 0 0 1 5.6 1c0 1.7-2.8 2.2-2.8 3.8m0 3.2h.01"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11 1.5 1.5M5 19l1.5-1.5m11-11L19 5"/></>,
  warning: <><path d="M10.3 4.4a2 2 0 0 1 3.4 0l7.3 13A1.8 1.8 0 0 1 19.3 20H4.7A1.8 1.8 0 0 1 3 17.4Z"/><path d="M12 9v4m0 3.5h.01"/></>,
  text: <><path d="M6 4h12m-6 0v12m-4 0h8M4 21h16"/></>,
  expand: <path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5"/>,
  reset: <><path d="M4 11a8 8 0 1 1 1.8 6M4 5v6h6"/></>,
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export function BrandMark() {
  return <span className="brand-mark" aria-hidden="true">
    {Array.from({ length: 6 }, (_, index) => <i key={index} />)}
  </span>
}
