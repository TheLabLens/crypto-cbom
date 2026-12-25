// 24-unit line art. Labels live in the surrounding link or control.
const paths = {
  board: 'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
  chains: 'M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1L11 5M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21l2-2',
  wallets: 'M20 8V6H6a2 2 0 0 1-.4-4H17v4M4 4v14a2 2 0 0 0 2 2h14v-5M21 10h-5a2.5 2.5 0 0 0 0 5h5zM16 12.5h.2',
  bridges: 'M2 16h20M6 20V4m12 16V4M2 11l4-5q6 12 12 0l4 5M10 11.5V16m4-4.5V16',
  defi: 'M2 9l10-6 10 6zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  zk: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  libraries: 'M3 4h4v16H3zM10 4v16M13 5l4-1 5 15-4 1zM3 8h4',
  primitives: 'M8 3H4v18h4M16 3h4v18h-4M12 8l4 4-4 4-4-4z',
  'single-points': 'M10.3 4a2 2 0 0 1 3.4 0L22 18a2 2 0 0 1-1.7 3H3.7A2 2 0 0 1 2 18zM12 9v5m0 3v.2',
  quantum: 'M12 12h.1M20 4C15-1-1 15 4 20S25 9 20 4ZM4 4C9-1 25 15 20 20S-1 9 4 4Z',
  'ai-math': 'M8 5h8M8 19h8M5 8v8M19 8v8M3 3h5v5H3zM16 3h5v5h-5zM3 16h5v5H3zM16 16h5v5h-5zM8 8l8 8M16 8l-8 8',
  atlas: 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M20 12a8 8 0 1 1-8-8M17 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 10l4-4',
  compare: 'M12 2v20M3 6h6v12H3zM15 6h6v12h-6z',
  matrix: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  applications: 'M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3',
  flow: 'M3 4v16M21 3v7m0 4v7M3 7c9 0 9 10 18 10M3 17c9 0 9-10 18-10',
  data: 'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  method: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  contribute: 'M14 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-9M18 2l4 4-10 10-5 1 1-5z',
  external: 'M10 4H4v16h16v-6M14 3h7v7M21 3L10 14',
  export: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  check: 'M5 13l4 4L19 7',
  chevronRight: 'M9 6l6 6-6 6',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
}
export type IconName = keyof typeof paths

export function Icon({ name, size = 16 }: { name: IconName; size?: 15 | 16 | 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
